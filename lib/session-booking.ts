import type { Prisma } from '@prisma/client';

export const occupiedSessionStatuses: Array<'CONFIRMED' | 'ATTENDED' | 'ABSENT'> = ['CONFIRMED', 'ATTENDED', 'ABSENT'];

export class SessionBookingError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function createBookedAssignment(tx: Prisma.TransactionClient, input: { sessionId: string; candidateId: string; enrollmentId: string }) {
  // Lock the candidate first so two simultaneous sessions cannot book the same person in overlapping slots.
  await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM Candidate WHERE id = ${input.candidateId} FOR UPDATE`;
  await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM EmploymentSession WHERE id = ${input.sessionId} FOR UPDATE`;
  const [schedule, enrollment] = await Promise.all([
    tx.employmentSession.findUnique({ where: { id: input.sessionId }, include: { trainer: { include: { user: true } }, course: true } }),
    tx.enrollment.findUnique({ where: { id: input.enrollmentId }, include: { candidate: true, course: true } }),
  ]);
  if (!schedule || schedule.status === 'CANCELLED' || schedule.status === 'COMPLETED') throw new SessionBookingError('Cette séance n’est pas disponible.', 409);
  if (!enrollment || enrollment.candidate.status === 'ARCHIVED' || enrollment.candidateId !== input.candidateId || enrollment.courseId !== schedule.courseId || !['APPROVED', 'ACTIVE'].includes(enrollment.status)) {
    throw new SessionBookingError('La candidate doit avoir une inscription approuvée à la formation de cette séance.', 400);
  }
  if (enrollment.deliveryMode !== schedule.deliveryMode) throw new SessionBookingError('La modalité de la séance doit correspondre à celle de l’inscription.', 409);
  const occupied = await tx.sessionAssignment.count({ where: { sessionId: schedule.id, status: { in: occupiedSessionStatuses } } });
  if (occupied >= 6) throw new SessionBookingError('Cette séance est complète (6 candidates maximum).', 409);
  const collision = await tx.sessionAssignment.findFirst({ where: { candidateId: input.candidateId, sessionDate: schedule.sessionDate, slot: schedule.slot, status: { in: occupiedSessionStatuses } }, select: { id: true } });
  if (collision) throw new SessionBookingError('Cette candidate a déjà une séance qui chevauche ce créneau.', 409);
  const assignment = await tx.sessionAssignment.create({ data: {
    sessionId: schedule.id, candidateId: input.candidateId, enrollmentId: enrollment.id,
    courseId: schedule.courseId, sessionDate: schedule.sessionDate, slot: schedule.slot,
  } });
  return { assignment, schedule, enrollment };
}
