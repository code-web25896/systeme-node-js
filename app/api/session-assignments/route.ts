import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';
import { createBookedAssignment, occupiedSessionStatuses, SessionBookingError } from '@/lib/session-booking';

const inputSchema = z.object({ sessionId: z.string().cuid(), candidateId: z.string().cuid(), enrollmentId: z.string().cuid() });

function errorResponse(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof SessionBookingError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (typeof error === 'object' && error && 'code' in error) {
    if (error.code === 'P2002') return NextResponse.json({ error: 'Cette candidate a déjà une séance à cette date et sur ce créneau.' }, { status: 409 });
    if (error.code === 'P2034') return NextResponse.json({ error: 'Réservation concurrente détectée. Actualisez le planning et réessayez.' }, { status: 409 });
  }
  return NextResponse.json({ error: 'Impossible d’enregistrer l’affectation.' }, { status: 500 });
}

async function notifyUsers(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0], userIds: (string | null | undefined)[], title: string, body: string) {
  const uniqueIds = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (uniqueIds.length) await tx.notification.createMany({ data: uniqueIds.map((userId) => ({ userId, title, body })) });
}

export async function POST(request: NextRequest) {
  const actor = await getServerSession(authOptions);
  try {
    await requirePermission(actor?.user.id, 'schedules:manage');
    const parsed = inputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Candidate, inscription ou séance invalide.' }, { status: 400 });
    const created = await db.$transaction(async (tx) => {
      const { assignment, schedule, enrollment } = await createBookedAssignment(tx, parsed.data);
      await tx.auditLog.create({ data: { actorId: actor!.user.id, action: 'session.assignment.confirmed', entity: 'SessionAssignment', entityId: assignment.id, metadata: { sessionId: schedule.id, candidateId: enrollment.candidateId } } });
      await notifyUsers(tx, [enrollment.candidate.userId, schedule.trainer.userId, actor!.user.id], 'Nouvelle affectation', `${enrollment.candidate.firstName} ${enrollment.candidate.lastName} est affectée à ${schedule.title} (${schedule.course.title}) le ${schedule.sessionDate.toISOString().slice(0, 10)}.`);
      return assignment;
    }, { isolationLevel: 'Serializable' });
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

const updateSchema = z.object({ action: z.enum(['CANCEL', 'RESCHEDULE']), sessionId: z.string().cuid().optional() });

export async function PATCH(request: NextRequest) {
  const actor = await getServerSession(authOptions);
  try {
    await requirePermission(actor?.user.id, 'schedules:manage');
    const assignmentId = request.nextUrl.searchParams.get('id');
    if (!assignmentId) return NextResponse.json({ error: 'Affectation manquante.' }, { status: 400 });
    const parsed = updateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success || (parsed.data.action === 'RESCHEDULE' && !parsed.data.sessionId)) return NextResponse.json({ error: 'Action ou nouvelle séance invalide.' }, { status: 400 });
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM SessionAssignment WHERE id = ${assignmentId} FOR UPDATE`;
      const current = await tx.sessionAssignment.findUnique({ where: { id: assignmentId }, include: { session: { include: { trainer: { include: { user: true } }, course: true } }, candidate: true, enrollment: true } });
      if (!current || !occupiedSessionStatuses.includes(current.status as typeof occupiedSessionStatuses[number])) throw new SessionBookingError('Affectation active introuvable.', 404);
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM Candidate WHERE id = ${current.candidateId} FOR UPDATE`;
      const targetId = parsed.data.action === 'RESCHEDULE' ? parsed.data.sessionId! : current.sessionId;
      const ids = [...new Set([current.sessionId, targetId])].sort();
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM EmploymentSession WHERE id IN (${ids[0]}, ${ids.length > 1 ? ids[1] : ids[0]}) ORDER BY id FOR UPDATE`;
      if (parsed.data.action === 'CANCEL') {
        const cancelled = await tx.sessionAssignment.update({ where: { id: current.id }, data: { status: 'CANCELLED' } });
        await tx.auditLog.create({ data: { actorId: actor!.user.id, action: 'session.assignment.cancelled', entity: 'SessionAssignment', entityId: current.id } });
        await notifyUsers(tx, [current.candidate.userId, current.session.trainer.userId, actor!.user.id], 'Séance annulée', `Votre affectation du ${current.sessionDate.toISOString().slice(0, 10)} (${current.slot === 'MORNING' ? '10:00–13:00' : '14:00–17:00'}) a été annulée.`);
        return { item: cancelled };
      }
      if (targetId === current.sessionId) throw new SessionBookingError('Choisissez une autre séance pour déplacer la candidate.', 400);
      const target = await tx.employmentSession.findUnique({ where: { id: targetId }, include: { trainer: { include: { user: true } }, course: true } });
      if (!target || target.status === 'CANCELLED' || target.status === 'COMPLETED' || target.courseId !== current.courseId || target.deliveryMode !== current.enrollment.deliveryMode) throw new SessionBookingError('La nouvelle séance doit être disponible et correspondre à la formation et à la modalité d’inscription.', 400);
      const occupied = await tx.sessionAssignment.count({ where: { sessionId: target.id, status: { in: occupiedSessionStatuses } } });
      if (occupied >= 6) throw new SessionBookingError('La nouvelle séance est complète.', 409);
      const collision = await tx.sessionAssignment.findFirst({ where: { id: { not: current.id }, candidateId: current.candidateId, sessionDate: target.sessionDate, slot: target.slot, status: { in: occupiedSessionStatuses } }, select: { id: true } });
      if (collision) throw new SessionBookingError('La candidate a déjà une séance sur ce créneau.', 409);
      await tx.sessionAssignment.update({ where: { id: current.id }, data: { status: 'RESCHEDULED' } });
      const moved = await tx.sessionAssignment.create({ data: { sessionId: target.id, candidateId: current.candidateId, enrollmentId: current.enrollmentId, courseId: target.courseId, sessionDate: target.sessionDate, slot: target.slot } });
      await tx.auditLog.create({ data: { actorId: actor!.user.id, action: 'session.assignment.rescheduled', entity: 'SessionAssignment', entityId: moved.id, metadata: { previousAssignmentId: current.id } } });
      await notifyUsers(tx, [current.candidate.userId, current.session.trainer.userId, target.trainer.userId, actor!.user.id], 'Séance déplacée', `La séance est maintenant prévue le ${target.sessionDate.toISOString().slice(0, 10)}, ${target.slot === 'MORNING' ? '10:00–13:00' : '14:00–17:00'}.`);
      return { item: moved, previousAssignmentId: current.id };
    }, { isolationLevel: 'Serializable' });
    return NextResponse.json(result);
  } catch (error) { return errorResponse(error); }
}
