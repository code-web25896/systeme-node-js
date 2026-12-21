import assert from 'node:assert/strict';
import { db } from '../lib/db';
import { seedDemoWorkflow } from '../prisma/demo-seed';
import { createBookedAssignment } from '../lib/session-booking';

const active: Array<'CONFIRMED'|'ATTENDED'|'ABSENT'> = ['CONFIRMED', 'ATTENDED', 'ABSENT'];

async function expectRejected(operation: Promise<unknown>, message: string) {
  let rejected = false;
  try { await operation; } catch { rejected = true; }
  assert.ok(rejected, message);
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL est requis.');
  if (process.env.NODE_ENV === 'production') throw new Error('Le scénario de vérification est réservé à une base hors production.');
  await seedDemoWorkflow(db);
  const trainerUser = await db.user.findUniqueOrThrow({ where: { email: 'sarah@aib.local' }, include: { trainer: true, roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } } });
  const candidateUser = await db.user.findUniqueOrThrow({ where: { email: 'amira@aib.local' }, include: { candidate: true, roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } } });
  const course = await db.course.findUniqueOrThrow({ where: { slug: 'glass-skin-demo' } });
  assert.ok(trainerUser.trainer && candidateUser.candidate);
  const date = new Date('2026-12-20T00:00:00.000Z');
  const morning = await db.employmentSession.findUniqueOrThrow({ where: { trainerId_sessionDate_slot: { trainerId: trainerUser.trainer.id, sessionDate: date, slot: 'MORNING' } } });
  const afternoon = await db.employmentSession.findUniqueOrThrow({ where: { trainerId_sessionDate_slot: { trainerId: trainerUser.trainer.id, sessionDate: date, slot: 'AFTERNOON' } } });
  const morningAssignments = await db.sessionAssignment.findMany({ where: { sessionId: morning.id, status: { in: active } } });
  assert.equal(morningAssignments.length, 6, 'Le scénario doit commencer avec six candidates dans la séance du matin.');
  assert.equal(await db.sessionAssignment.count({ where: { sessionId: afternoon.id, status: { in: active } } }), 0, 'La séance de l’après-midi doit rester libre.');

  const seventh = await db.enrollment.findFirstOrThrow({ where: { courseId: course.id, candidate: { email: 'candidate7@example.test' }, status: 'APPROVED' } });
  await expectRejected(db.$transaction(tx => createBookedAssignment(tx, { sessionId: morning.id, candidateId: seventh.candidateId, enrollmentId: seventh.id }), { isolationLevel: 'Serializable' }), 'Le service de réservation doit refuser une septième candidate.');

  const trainerPermissionKeys = trainerUser.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key));
  const candidatePermissionKeys = candidateUser.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key));
  assert.ok(trainerPermissionKeys.includes('schedules:read'));
  assert.ok(!trainerPermissionKeys.includes('schedules:manage'));
  assert.ok(candidatePermissionKeys.includes('candidate:own:read'));
  assert.ok(!candidatePermissionKeys.includes('candidates:read'));
  assert.equal(await db.sessionAssignment.count({ where: { candidate: { userId: candidateUser.id }, status: { in: active } } }), 1, 'Le portail candidate ne doit retrouver que ses affectations.');
  assert.equal(await db.sessionAssignment.count({ where: { session: { trainerId: trainerUser.trainer.id }, status: { in: active } } }), 6, 'Le planning formatrice contient ses six candidates uniquement.');

  await expectRejected(db.employmentSession.create({ data: { trainerId: trainerUser.trainer.id, courseId: course.id, sessionDate: date, slot: 'MORNING' } }), 'Une formatrice ne peut pas avoir deux séances simultanées.');

  const otherTrainer = await db.trainer.create({ data: { specialties: ['Skincare'], languages: ['fr'] } });
  await db.courseTrainer.create({ data: { trainerId: otherTrainer.id, courseId: course.id } });
  const overlapping = await db.employmentSession.create({ data: { trainerId: otherTrainer.id, courseId: course.id, sessionDate: date, slot: 'MORNING' } });
  const amiraEnrollment = await db.enrollment.findFirstOrThrow({ where: { candidateId: candidateUser.candidate!.id, courseId: course.id, status: 'APPROVED' } });
  await expectRejected(db.$transaction(tx => createBookedAssignment(tx, { sessionId: overlapping.id, candidateId: candidateUser.candidate!.id, enrollmentId: amiraEnrollment.id }), { isolationLevel: 'Serializable' }), 'Une candidate ne peut pas avoir deux séances qui se chevauchent.');
  await db.employmentSession.delete({ where: { id: overlapping.id } });
  await db.courseTrainer.delete({ where: { courseId_trainerId: { courseId: course.id, trainerId: otherTrainer.id } } });
  await db.trainer.delete({ where: { id: otherTrainer.id } });

  const original = morningAssignments[0];
  await db.sessionAssignment.update({ where: { id: original.id }, data: { status: 'RESCHEDULED' } });
  const { assignment: moved } = await db.$transaction(tx => createBookedAssignment(tx, { sessionId: afternoon.id, candidateId: original.candidateId, enrollmentId: original.enrollmentId }), { isolationLevel: 'Serializable' });
  assert.equal(await db.sessionAssignment.count({ where: { sessionId: morning.id, status: { in: active } } }), 5);
  assert.equal(await db.sessionAssignment.count({ where: { sessionId: afternoon.id, status: { in: active } } }), 1);
  await db.sessionAssignment.update({ where: { id: moved.id }, data: { status: 'CANCELLED' } });
  assert.equal(await db.sessionAssignment.count({ where: { sessionId: afternoon.id, status: { in: active } } }), 0, 'L’annulation libère une place.');
  await db.sessionAssignment.update({ where: { id: original.id }, data: { status: 'CONFIRMED' } });

  const concurrencyOriginal = morningAssignments[1];
  await db.sessionAssignment.update({ where: { id: concurrencyOriginal.id }, data: { status: 'CANCELLED' } });
  const results = await Promise.allSettled([
    db.$transaction(tx => createBookedAssignment(tx, { sessionId: morning.id, candidateId: concurrencyOriginal.candidateId, enrollmentId: concurrencyOriginal.enrollmentId }), { isolationLevel: 'Serializable' }),
    db.$transaction(tx => createBookedAssignment(tx, { sessionId: morning.id, candidateId: seventh.candidateId, enrollmentId: seventh.id }), { isolationLevel: 'Serializable' }),
  ]);
  assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1, 'Deux réservations concurrentes ne peuvent prendre que la dernière place une fois.');
  const successful = results.find((x): x is PromiseFulfilledResult<Awaited<ReturnType<typeof createBookedAssignment>>> => x.status === 'fulfilled');
  if (successful) await db.sessionAssignment.update({ where: { id: successful.value.assignment.id }, data: { status: 'CANCELLED' } });
  await db.sessionAssignment.update({ where: { id: concurrencyOriginal.id }, data: { status: 'CONFIRMED' } });
  assert.equal(await db.sessionAssignment.count({ where: { sessionId: morning.id, status: { in: active } } }), 6);
  console.log('Workflow vérifié : inscription, capacité 6, 7e refusée, slots séparés, unicité formatrice/candidate, déplacement, annulation, concurrence et permissions.');
}

main().finally(async () => db.$disconnect());
