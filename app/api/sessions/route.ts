import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';
import { getScheduleState } from '@/lib/schedule-rules';
import { createBookedAssignment } from '@/lib/session-booking';

const inputSchema = z.object({
  title: z.string().trim().min(1).max(160), trainerId: z.string().cuid(), courseId: z.string().cuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.enum(['MORNING', 'AFTERNOON']), deliveryMode:z.enum(['IN_PERSON','ONLINE']).default('IN_PERSON'), meetingUrl:z.string().trim().url().max(191).optional().or(z.literal('')), location: z.string().trim().max(160).optional(),
  candidateIds: z.array(z.string().cuid()).max(6).default([]),
});
const activeAssignment: Array<'CONFIRMED' | 'ATTENDED' | 'ABSENT'> = ['CONFIRMED', 'ATTENDED', 'ABSENT'];

function parseDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'schedules:read');
    const params = request.nextUrl.searchParams;
    const selected = parseDate(params.get('date')) || new Date(new Date().toISOString().slice(0, 10));
    const view = params.get('view') === 'week' || params.get('view') === 'month' ? params.get('view')! : 'day';
    const start = new Date(selected);
    if (view === 'week') start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
    else if (view === 'month') start.setUTCDate(1);
    const end = new Date(start);
    if (view === 'month') end.setUTCMonth(end.getUTCMonth() + 1);
    else end.setUTCDate(end.getUTCDate() + (view === 'week' ? 7 : 1));
    const calendarStart = new Date(start);
    const calendarEnd = new Date(end);
    if (view === 'month') {
      calendarStart.setUTCDate(calendarStart.getUTCDate() - ((calendarStart.getUTCDay() + 6) % 7));
      calendarEnd.setTime(calendarStart.getTime());
      calendarEnd.setUTCDate(calendarEnd.getUTCDate() + 42);
    }
    const roles = session!.user.roles || [];
    const trainerScope = roles.includes('TRAINER') ? { trainer: { userId: session!.user.id } } : {};
    const [sessions, trainers, courses, enrollments] = await Promise.all([
      db.employmentSession.findMany({
        where: { sessionDate: { gte: calendarStart, lt: calendarEnd }, ...trainerScope, ...(params.get('trainerId') ? { trainerId: params.get('trainerId')! } : {}), ...(params.get('courseId') ? { courseId: params.get('courseId')! } : {}) },
        orderBy: [{ sessionDate: 'asc' }, { slot: 'asc' }],
        include: { trainer: { include: { user: { select: { firstName: true, lastName: true } } } }, course: { select: { id: true, title: true, category: true, price: true, durationHours: true } }, assignments: { where: { status: { in: activeAssignment } }, include: { candidate: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } }, enrollment: { select: { id: true, status: true } } }, orderBy: { createdAt: 'asc' } } },
      }),
      roles.includes('TRAINER') ? db.trainer.findMany({ where: { userId: session!.user.id, user: { is: { active: true } } }, select: { id: true, user: { select: { firstName: true, lastName: true } }, courses: { select: { courseId: true } } } }) : db.trainer.findMany({ where:{user:{is:{active:true}}}, select: { id: true, user: { select: { firstName: true, lastName: true } }, courses: { select: { courseId: true } } }, orderBy: { createdAt: 'asc' } }),
      db.course.findMany({ where: { status: 'PUBLISHED' }, select: { id: true, title: true, category: true }, orderBy: { title: 'asc' } }),
      roles.includes('TRAINER') ? [] : db.enrollment.findMany({ where: { status: { in: ['APPROVED', 'ACTIVE'] } }, select: { id: true, deliveryMode:true, candidate: { select: { id: true, firstName: true, lastName: true } }, course: { select: { id: true, title: true } } }, orderBy: { enrolledAt: 'desc' }, take: 500 }),
    ]);
    const items = sessions.map((item) => {
      const count = item.assignments.length;
      const availability = getScheduleState(item.status, count);
      return { ...item, date: item.sessionDate.toISOString().slice(0, 10), occupied: availability.occupied, capacity: availability.capacity, remaining: availability.remaining, computedStatus: availability.status };
    }).filter((item) => params.get('availability') !== 'available' || ['AVAILABLE', 'PLACES_AVAILABLE'].includes(item.computedStatus));
    return NextResponse.json({ items, trainers, courses, enrollments, start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Impossible de charger le planning.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'schedules:manage');
    const input = inputSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: 'Vérifiez la date, la formation, la formatrice et le créneau.' }, { status: 400 });
    const date = parseDate(input.data.date);
    if (!date) return NextResponse.json({ error: 'Date invalide.' }, { status: 400 });
    if (input.data.deliveryMode === 'ONLINE' && !input.data.meetingUrl) return NextResponse.json({ error: 'Ajoute le lien Zoom de la séance en ligne.' }, { status: 400 });
    const courseTrainer = await db.courseTrainer.findUnique({ where: { courseId_trainerId: { courseId: input.data.courseId, trainerId: input.data.trainerId } }, include: { course: { select: { status: true } },trainer:{include:{user:{select:{active:true}}}} } });
    if (!courseTrainer || courseTrainer.course.status !== 'PUBLISHED' || !courseTrainer.trainer.user?.active) return NextResponse.json({ error: 'Cette formatrice n’est pas affectée à cette formation publiée.' }, { status: 400 });
    const weeklyAvailabilityCount = await db.trainerAvailability.count({ where: { trainerId: input.data.trainerId } });
    if (weeklyAvailabilityCount) {
      const enabled = await db.trainerAvailability.findUnique({ where: { trainerId_weekday_slot: { trainerId: input.data.trainerId, weekday: date.getUTCDay(), slot: input.data.slot } }, select: { enabled: true } });
      if (!enabled?.enabled) return NextResponse.json({ error: 'La formatrice n’est pas disponible sur ce créneau.' }, { status: 409 });
    }
    const created = await db.$transaction(async (tx) => {
      const previous = await tx.employmentSession.findUnique({ where: { trainerId_sessionDate_slot: { trainerId: input.data.trainerId, sessionDate: date, slot: input.data.slot } }, select: { id: true, status: true } });
      if (previous?.status === 'CANCELLED') {
        // Older versions only hid cancelled slots. Remove that tombstone so the
        // same trainer can be scheduled again at the now-free time.
        await tx.sessionAssignment.deleteMany({ where: { sessionId: previous.id } });
        await tx.employmentSession.delete({ where: { id: previous.id } });
      }
      const item = await tx.employmentSession.create({ data: { title: input.data.title, trainerId: input.data.trainerId, courseId: input.data.courseId, sessionDate: date, slot: input.data.slot, deliveryMode:input.data.deliveryMode, meetingUrl:input.data.deliveryMode==='ONLINE'?input.data.meetingUrl:null, location: input.data.deliveryMode==='IN_PERSON'?input.data.location || null:null } });
      for (const candidateId of [...new Set(input.data.candidateIds)]) {
        const enrollment = await tx.enrollment.findFirst({ where: { candidateId, courseId: input.data.courseId, status: { in: ['APPROVED', 'ACTIVE'] } }, select: { id: true } });
        if (!enrollment) throw Object.assign(new Error('Chaque candidate sélectionnée doit avoir une inscription approuvée à cette formation.'), { status: 400 });
        await createBookedAssignment(tx, { sessionId: item.id, candidateId, enrollmentId: enrollment.id });
      }
      await tx.auditLog.create({ data: { actorId: session!.user.id, action: 'schedule.created', entity: 'EmploymentSession', entityId: item.id } });
      return item;
    }, { isolationLevel: 'Serializable' });
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof Error && 'status' in error) return NextResponse.json({ error: error.message }, { status: Number(error.status) });
    if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002') return NextResponse.json({ error: 'Ce créneau existe déjà pour cette formatrice.' }, { status: 409 });
    return NextResponse.json({ error: 'Impossible de créer le créneau.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const actor = await getServerSession(authOptions);
  try {
    await requirePermission(actor?.user.id, 'schedules:manage');
    const sessionId = request.nextUrl.searchParams.get('id');
    if (!sessionId) return NextResponse.json({ error: 'Séance manquante.' }, { status: 400 });
    const input = z.object({ action: z.literal('CANCEL') }).safeParse(await request.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: 'Action invalide.' }, { status: 400 });
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM EmploymentSession WHERE id = ${sessionId} FOR UPDATE`;
      const schedule = await tx.employmentSession.findUnique({ where: { id: sessionId }, include: { trainer: { include: { user: true } }, course: true, assignments: { where: { status: { in: ['CONFIRMED', 'ATTENDED', 'ABSENT'] } }, include: { candidate: { select: { userId: true, firstName: true, lastName: true } } } } } });
      if (!schedule) throw Object.assign(new Error('Séance introuvable.'), { status: 404 });
      if (schedule.status === 'CANCELLED') throw Object.assign(new Error('Cette séance est déjà annulée.'), { status: 409 });
      if (schedule.status === 'COMPLETED') throw Object.assign(new Error('Une séance terminée ne peut pas être annulée.'), { status: 409 });
      await tx.employmentSession.update({ where: { id: sessionId }, data: { status: 'CANCELLED' } });
      await tx.sessionAssignment.updateMany({ where: { sessionId, status: { in: ['CONFIRMED', 'ATTENDED', 'ABSENT'] } }, data: { status: 'CANCELLED' } });
      await tx.auditLog.create({ data: { actorId: actor!.user.id, action: 'schedule.cancelled', entity: 'EmploymentSession', entityId: sessionId } });
      await tx.auditLog.createMany({ data: schedule.assignments.map((a) => ({ actorId: actor!.user.id, action: 'session.assignment.cancelled', entity: 'SessionAssignment', entityId: a.id })) });
      const recipients = [...new Set([actor!.user.id, schedule.trainer.userId, ...schedule.assignments.map((a) => a.candidate.userId)].filter((id): id is string => Boolean(id)))];
      if (recipients.length) await tx.notification.createMany({ data: recipients.map((userId) => ({ userId, title: 'Séance annulée', body: `${schedule.title} · ${schedule.course.title} du ${schedule.sessionDate.toISOString().slice(0, 10)} (${schedule.slot === 'MORNING' ? '10h00–13h00' : '14h00–17h00'}) a été annulée. Les places ont été libérées.` })) });
      return { cancelledAssignments: schedule.assignments.length };
    }, { isolationLevel: 'Serializable' });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof Error && 'status' in error) return NextResponse.json({ error: error.message }, { status: Number(error.status) });
    if (typeof error === 'object' && error && 'code' in error && error.code === 'P2034') return NextResponse.json({ error: 'Modification concurrente détectée. Réessayez.' }, { status: 409 });
    return NextResponse.json({ error: 'Impossible d’annuler cette séance.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const actor = await getServerSession(authOptions);
  try {
    await requirePermission(actor?.user.id, 'schedules:manage');
    const sessionId = request.nextUrl.searchParams.get('id');
    if (!sessionId) return NextResponse.json({ error: 'Séance manquante.' }, { status: 400 });
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM EmploymentSession WHERE id = ${sessionId} FOR UPDATE`;
      const schedule = await tx.employmentSession.findUnique({
        where: { id: sessionId },
        include: {
          course: { select: { title: true } },
          trainer: { select: { userId: true } },
          assignments: { include: { candidate: { select: { userId: true } } } },
        },
      });
      if (!schedule) throw Object.assign(new Error('Séance introuvable.'), { status: 404 });
      const recipients = [...new Set([schedule.trainer.userId, ...schedule.assignments.map((item) => item.candidate.userId)].filter((id): id is string => Boolean(id)))];
      if (recipients.length) await tx.notification.createMany({ data: recipients.map((userId) => ({ userId, title: 'Séance supprimée', body: `${schedule.title} · ${schedule.course.title} du ${schedule.sessionDate.toISOString().slice(0, 10)} a été supprimée du planning.` })) });
      await tx.auditLog.create({ data: { actorId: actor!.user.id, action: 'schedule.deleted', entity: 'EmploymentSession', entityId: schedule.id, metadata: { title: schedule.title, date: schedule.sessionDate.toISOString().slice(0, 10), slot: schedule.slot, deletedAssignments: schedule.assignments.length } } });
      await tx.auditLog.createMany({ data: schedule.assignments.map((item) => ({ actorId: actor!.user.id, action: 'session.assignment.deleted', entity: 'SessionAssignment', entityId: item.id })) });
      await tx.sessionAssignment.deleteMany({ where: { sessionId } });
      await tx.employmentSession.delete({ where: { id: sessionId } });
      return { deletedAssignments: schedule.assignments.length };
    }, { isolationLevel: 'Serializable' });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof Error && 'status' in error) return NextResponse.json({ error: error.message }, { status: Number(error.status) });
    if (typeof error === 'object' && error && 'code' in error && error.code === 'P2034') return NextResponse.json({ error: 'Modification concurrente détectée. Réessayez.' }, { status: 409 });
    return NextResponse.json({ error: 'Impossible de supprimer cette séance.' }, { status: 500 });
  }
}

export async function PUT(request:NextRequest){
 const actor=await getServerSession(authOptions);
 try{
  await requirePermission(actor?.user.id,'schedules:manage');const sessionId=request.nextUrl.searchParams.get('id');if(!sessionId)return NextResponse.json({error:'Séance manquante.'},{status:400});
  const parsed=z.object({title:z.string().trim().min(1).max(160),trainerId:z.string().cuid(),courseId:z.string().cuid(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),slot:z.enum(['MORNING','AFTERNOON']),deliveryMode:z.enum(['IN_PERSON','ONLINE']).default('IN_PERSON'),meetingUrl:z.string().trim().url().max(191).optional().or(z.literal('')),location:z.string().trim().max(160).nullable().optional()}).safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:'Vérifie le titre, la date, la formation, la formatrice et le créneau.'},{status:400});const date=parseDate(parsed.data.date);if(!date)return NextResponse.json({error:'Date invalide.'},{status:400});
  const item=await db.$transaction(async tx=>{await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM EmploymentSession WHERE id = ${sessionId} FOR UPDATE`;const current=await tx.employmentSession.findUnique({where:{id:sessionId},include:{trainer:{select:{userId:true}},assignments:{where:{status:{in:activeAssignment}},include:{candidate:{select:{userId:true}}}}}});if(!current)throw Object.assign(new Error('Séance introuvable.'),{status:404});if(current.status==='CANCELLED'||current.status==='COMPLETED')throw Object.assign(new Error('Une séance annulée ou terminée ne peut pas être modifiée.'),{status:409});if(parsed.data.deliveryMode==='ONLINE'&&!parsed.data.meetingUrl)throw Object.assign(new Error('Ajoute le lien Zoom de la séance en ligne.'),{status:400});
   const courseTrainer=await tx.courseTrainer.findUnique({where:{courseId_trainerId:{courseId:parsed.data.courseId,trainerId:parsed.data.trainerId}},include:{course:{select:{status:true}},trainer:{include:{user:{select:{active:true}}}}}});if(!courseTrainer||courseTrainer.course.status!=='PUBLISHED'||!courseTrainer.trainer.user?.active)throw Object.assign(new Error('La formatrice doit être associée à cette formation publiée.'),{status:400});if(current.assignments.length&&parsed.data.deliveryMode!==current.deliveryMode)throw Object.assign(new Error('Annule ou déplace les candidates avant de changer la modalité.'),{status:409});if(current.assignments.length&&parsed.data.courseId!==current.courseId)throw Object.assign(new Error('Annule ou déplace les candidates avant de changer la formation.'),{status:409});
   const weeklyCount=await tx.trainerAvailability.count({where:{trainerId:parsed.data.trainerId}});if(weeklyCount){const available=await tx.trainerAvailability.findUnique({where:{trainerId_weekday_slot:{trainerId:parsed.data.trainerId,weekday:date.getUTCDay(),slot:parsed.data.slot}},select:{enabled:true}});if(!available?.enabled)throw Object.assign(new Error('La formatrice est indisponible sur ce jour et ce créneau.'),{status:409});}
   for(const assignment of current.assignments){const collision=await tx.sessionAssignment.findFirst({where:{id:{not:assignment.id},candidateId:assignment.candidateId,sessionDate:date,slot:parsed.data.slot,status:{in:activeAssignment}},select:{id:true}});if(collision)throw Object.assign(new Error('Le changement créerait un chevauchement pour une candidate inscrite.'),{status:409});}
   const saved=await tx.employmentSession.update({where:{id:sessionId},data:{title:parsed.data.title,trainerId:parsed.data.trainerId,courseId:parsed.data.courseId,sessionDate:date,slot:parsed.data.slot,deliveryMode:parsed.data.deliveryMode,meetingUrl:parsed.data.deliveryMode==='ONLINE'?parsed.data.meetingUrl:null,location:parsed.data.deliveryMode==='IN_PERSON'?parsed.data.location||null:null}});await tx.sessionAssignment.updateMany({where:{sessionId,status:{in:activeAssignment}},data:{sessionDate:date,slot:parsed.data.slot}});await tx.auditLog.create({data:{actorId:actor!.user.id,action:'schedule.updated',entity:'EmploymentSession',entityId:sessionId,metadata:{date:parsed.data.date,slot:parsed.data.slot,trainerId:parsed.data.trainerId,title:parsed.data.title}}});const recipients=[...new Set([current.trainer.userId,courseTrainer.trainer.userId,...current.assignments.map(a=>a.candidate.userId)].filter((id):id is string=>Boolean(id)))];if(recipients.length)await tx.notification.createMany({data:recipients.map(userId=>({userId,title:'Séance mise à jour',body:`${saved.title} · ${saved.sessionDate.toISOString().slice(0,10)} · ${saved.slot==='MORNING'?'10h00–13h00':'14h00–17h00'} a été modifiée dans le planning.`}))});return saved;
  },{isolationLevel:'Serializable'});return NextResponse.json({item});
 }catch(error){if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});if(error instanceof Error&&'status'in error)return NextResponse.json({error:error.message},{status:Number(error.status)});if(typeof error==='object'&&error&&'code'in error&&error.code==='P2002')return NextResponse.json({error:'Cette formatrice a déjà une séance à cette date et ce créneau.'},{status:409});return NextResponse.json({error:'Impossible de modifier cette séance.'},{status:500});}
}
