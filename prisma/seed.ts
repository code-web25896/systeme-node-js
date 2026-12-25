import { PrismaClient } from '@prisma/client';
import { seedDemoWorkflow } from './demo-seed';

const prisma = new PrismaClient();
const adminEmail = 'admin@aib-management.com';
const adminPasswordHash = '$2b$12$qj8f6FqlZRf9Z3q.uKkRm./DJaj7HixNkmK1VoGjV4470KILTz3Tq';

const permissionKeys = [
  'dashboard:read', 'candidates:read', 'candidates:write', 'students:read', 'students:write',
  'trainers:read', 'trainers:write', 'courses:read', 'courses:write', 'events:read', 'events:write',
  'finance:read', 'finance:write', 'certificates:read', 'certificates:write', 'crm:read', 'crm:write',
  'documents:read', 'documents:write', 'reports:read', 'settings:write', 'users:manage', 'jobs:read',
  'jobs:write', 'own:read', 'partner:manage', 'enrollments:manage', 'schedules:read', 'schedules:manage', 'candidate:own:read',
] as const;

const rolePermissions: Record<string, readonly string[]> = {
  SUPER_ADMIN: permissionKeys,
  ADMIN: permissionKeys.filter((key) => key !== 'users:manage'),
  ENROLLMENT_MANAGER: ['dashboard:read', 'candidates:read', 'candidates:write', 'students:read', 'students:write', 'courses:read', 'events:read', 'crm:read', 'crm:write', 'documents:read', 'documents:write', 'enrollments:manage', 'schedules:read', 'schedules:manage'],
  ACADEMIC_MANAGER: ['dashboard:read', 'students:read', 'students:write', 'trainers:read', 'trainers:write', 'courses:read', 'courses:write', 'events:read', 'events:write', 'certificates:read', 'certificates:write', 'reports:read', 'documents:read', 'documents:write', 'enrollments:manage', 'schedules:read', 'schedules:manage'],
  FINANCE_MANAGER: ['dashboard:read', 'finance:read', 'finance:write', 'reports:read'],
  HR_MANAGER: ['dashboard:read', 'trainers:read', 'trainers:write', 'jobs:read', 'jobs:write', 'students:read', 'reports:read'],
  TRAINER: ['courses:read', 'events:read', 'students:read', 'own:read', 'schedules:read'],
  STUDENT: ['own:read', 'candidate:own:read'],
  PARTNER: ['jobs:read', 'partner:manage'],
};

async function main() {
  const permissions = await Promise.all(permissionKeys.map((key) => prisma.permission.upsert({
    where: { key }, update: {}, create: { key },
  })));
  const byKey = new Map(permissions.map((permission) => [permission.key, permission.id]));

  for (const [key, permissionKeysForRole] of Object.entries(rolePermissions)) {
    const role = await prisma.role.upsert({ where: { key }, update: {}, create: { key, name: key.replaceAll('_', ' ') } });
    for (const permissionKey of permissionKeysForRole) {
      const permissionId = byKey.get(permissionKey);
      if (!permissionId) throw new Error(`Permission non initialisée: ${permissionKey}`);
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {}, create: { roleId: role.id, permissionId },
      });
    }
  }

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: 'SUPER_ADMIN' } });
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { firstName: 'Hanen', lastName: 'AIB', passwordHash: adminPasswordHash, active: true },
    create: { email: adminEmail, firstName: 'Hanen', lastName: 'AIB', passwordHash: adminPasswordHash },
  });
  const adminId = admin.id;
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: adminRole.id } },
    update: {}, create: { userId: admin.id, roleId: adminRole.id },
  });
  if (process.env.AIB_SEED_DEMO_DATA === 'true') await seedDemoWorkflow(prisma, adminId);
}

main().finally(async () => prisma.$disconnect());
