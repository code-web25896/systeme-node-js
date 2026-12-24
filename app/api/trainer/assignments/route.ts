import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';

export async function PATCH(request: NextRequest) {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'schedules:read');
    if (!session?.user.roles.includes('TRAINER')) return NextResponse.json({ error: 'Accès réservé aux formatrices.' }, { status: 403 });
    const body = z.object({ assignmentId: z.string().cuid(), status: z.enum(['ATTENDED','ABSENT']), note: z.string().trim().max(500).optional() }).safeParse(await request.json().catch(()=>null));
    if (!body.success) return NextResponse.json({ error: 'Présence invalide.' }, { status: 400 });
    const trainer = await db.trainer.findUnique({ where: { userId: session.user.id }, select: { id: true } });
    if (!trainer) return NextResponse.json({ error: 'Profil formatrice introuvable.' }, { status: 404 });
    const assignment = await db.sessionAssignment.findFirst({ where: { id: body.data.assignmentId, session: { trainerId: trainer.id }, status: { in: ['CONFIRMED','ATTENDED','ABSENT'] } }, include: { candidate: { select: { userId: true, firstName: true, lastName: true } }, session: { select: { sessionDate: true, slot: true } } } });
    if (!assignment) return NextResponse.json({ error: 'Cette affectation n’existe pas dans votre planning.' }, { status: 404 });
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
    const sessionDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' }).format(assignment.session.sessionDate);
    if (sessionDay > today) return NextResponse.json({ error: 'La présence peut être saisie le jour de la séance ou après.' }, { status: 400 });
    const result = await db.$transaction(async (tx) => {
      const updated = await tx.sessionAssignment.update({ where: { id: assignment.id }, data: { status: body.data.status } });
      await tx.attendance.upsert({
        where: { assignmentId: assignment.id },
        update: { present: body.data.status === 'ATTENDED', note: body.data.note || null },
        create: { assignmentId: assignment.id, enrollmentId: assignment.enrollmentId, sessionDate: assignment.session.sessionDate, present: body.data.status === 'ATTENDED', note: body.data.note || null },
      });
      await tx.auditLog.create({ data: { actorId: session.user.id, action: `session.attendance.${body.data.status.toLowerCase()}`, entity: 'SessionAssignment', entityId: assignment.id } });
      if (assignment.candidate.userId) await tx.notification.create({ data: { userId: assignment.candidate.userId, title: 'Présence mise à jour', body: `La présence de ${assignment.candidate.firstName} ${assignment.candidate.lastName} a été enregistrée.` } });
      return updated;
    });
    return NextResponse.json({ item: result });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Impossible d’enregistrer la présence.' }, { status: 500 });
  }
}
