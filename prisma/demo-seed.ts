import type { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

function requireDemoPassword(name: string) {
  const password = process.env[name];
  if (!password || password.length < 16 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error(`${name} doit contenir 16 à 72 octets pour créer les comptes de démonstration.`);
  }
  return password;
}

export async function seedDemoWorkflow(prisma: PrismaClient, adminId?: string) {
  if (process.env.NODE_ENV === 'production') throw new Error('Le jeu de démonstration est interdit en production.');
  const [trainerPassword, candidatePassword] = await Promise.all([
    bcrypt.hash(requireDemoPassword('AIB_DEMO_TRAINER_PASSWORD'), 12),
    bcrypt.hash(requireDemoPassword('AIB_DEMO_CANDIDATE_PASSWORD'), 12),
  ]);
  const trainerUser = await prisma.user.upsert({
    where: { email: 'sarah@aib.local' },
    update: { passwordHash: trainerPassword, active: true },
    create: { email: 'sarah@aib.local', firstName: 'Sarah', lastName: 'Ben Salem', passwordHash: trainerPassword },
  });
  const candidateUser = await prisma.user.upsert({
    where: { email: 'amira@aib.local' },
    update: { passwordHash: candidatePassword, active: true },
    create: { email: 'amira@aib.local', firstName: 'Amira', lastName: 'Ben Ali', passwordHash: candidatePassword },
  });
  const trainerRole = await prisma.role.findUniqueOrThrow({ where: { key: 'TRAINER' } });
  const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: 'STUDENT' } });
  await prisma.userRole.upsert({ where: { userId_roleId: { userId: trainerUser.id, roleId: trainerRole.id } }, update: {}, create: { userId: trainerUser.id, roleId: trainerRole.id } });
  await prisma.userRole.upsert({ where: { userId_roleId: { userId: candidateUser.id, roleId: studentRole.id } }, update: {}, create: { userId: candidateUser.id, roleId: studentRole.id } });

  const trainer = await prisma.trainer.upsert({
    where: { userId: trainerUser.id },
    update: { specialties: ['Skincare', 'Glass Skin'], country: 'Tunisie' },
    create: { userId: trainerUser.id, biography: 'Formatrice spécialisée en soins du visage.', specialties: ['Skincare', 'Glass Skin'], languages: ['fr', 'ar'], country: 'Tunisie' },
  });
  const course = await prisma.course.upsert({
    where: { slug: 'glass-skin-demo' },
    update: { status: 'PUBLISHED', title: 'Glass Skin', category: 'Soins du visage', price: '480.000', currency: 'TND', durationHours: 6 },
    create: { slug: 'glass-skin-demo', title: 'Glass Skin', description: 'Routine et techniques professionnelles de soin Glass Skin.', category: 'Soins du visage', level: 'Intermédiaire', durationHours: 6, price: '480.000', currency: 'TND', capacity: 12, status: 'PUBLISHED' },
  });
  await prisma.courseTrainer.upsert({ where: { courseId_trainerId: { courseId: course.id, trainerId: trainer.id } }, update: {}, create: { courseId: course.id, trainerId: trainer.id } });

  const candidateNames = [
    ['Amira', 'Ben Ali'], ['Ines', 'Trabelsi'], ['Maya', 'Gharbi'], ['Nour', 'Haddad'],
    ['Sarra', 'Youssef'], ['Lina', 'Mansour'], ['Yasmine', 'Jaziri'],
  ];
  const enrollments = [];
  for (const [index, [firstName, lastName]] of candidateNames.entries()) {
    const email = index === 0 ? 'amira@example.test' : `candidate${index + 1}@example.test`;
    const candidate = await prisma.candidate.upsert({
      where: { email },
      update: { firstName, lastName, status: 'ENROLLED', ...(index === 0 ? { userId: candidateUser.id } : {}) },
      create: { firstName, lastName, email, phone: `+2162000000${index + 1}`, country: 'Tunisie', city: 'Tunis', status: 'ENROLLED', source: 'DEMO', ownerId: adminId || null, ...(index === 0 ? { userId: candidateUser.id } : {}) },
    });
    let enrollment = await prisma.enrollment.findFirst({ where: { candidateId: candidate.id, courseId: course.id, status: { notIn: ['CANCELLED', 'REJECTED', 'WITHDRAWN'] } } });
    if (!enrollment) enrollment = await prisma.enrollment.create({ data: { candidateId: candidate.id, courseId: course.id, status: 'APPROVED', priceAtEnrollment: course.price, currency: course.currency } });
    enrollments.push(enrollment);
  }

  const date = new Date('2026-12-20T00:00:00.000Z');
  const morning = await prisma.employmentSession.upsert({
    where: { trainerId_sessionDate_slot: { trainerId: trainer.id, sessionDate: date, slot: 'MORNING' } },
    update: { courseId: course.id, location: 'AIB · Tunis', status: 'AVAILABLE' },
    create: { trainerId: trainer.id, courseId: course.id, sessionDate: date, slot: 'MORNING', location: 'AIB · Tunis' },
  });
  await prisma.employmentSession.upsert({
    where: { trainerId_sessionDate_slot: { trainerId: trainer.id, sessionDate: date, slot: 'AFTERNOON' } },
    update: { courseId: course.id, location: 'AIB · Tunis', status: 'AVAILABLE' },
    create: { trainerId: trainer.id, courseId: course.id, sessionDate: date, slot: 'AFTERNOON', location: 'AIB · Tunis' },
  });
  for (const enrollment of enrollments.slice(0, 6)) {
    const existing = await prisma.sessionAssignment.findFirst({ where: { sessionId: morning.id, candidateId: enrollment.candidateId, status: { in: ['CONFIRMED', 'ATTENDED', 'ABSENT'] } } });
    if (!existing) await prisma.sessionAssignment.create({ data: { sessionId: morning.id, candidateId: enrollment.candidateId, enrollmentId: enrollment.id, courseId: course.id, sessionDate: date, slot: 'MORNING' } });
  }
  const notification = await prisma.notification.findFirst({ where: { userId: candidateUser.id, title: 'Séance Glass Skin confirmée' } });
  if (!notification) await prisma.notification.create({ data: { userId: candidateUser.id, title: 'Séance Glass Skin confirmée', body: 'Votre séance est prévue le 20 décembre 2026, de 10h00 à 13h00 avec Sarah.' } });
  if (adminId) {
    const adminNotification = await prisma.notification.findFirst({ where: { userId: adminId, title: 'Planning de démonstration prêt' } });
    if (!adminNotification) await prisma.notification.create({ data: { userId: adminId, title: 'Planning de démonstration prêt', body: 'Six candidates sont affectées à la séance Glass Skin du matin. Le créneau de l’après-midi reste disponible.' } });
  }
}
