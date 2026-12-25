import { db } from '@/lib/db';

const accountRoles = {
  TRAINER: ['courses:read', 'events:read', 'students:read', 'own:read', 'schedules:read'],
  STUDENT: ['own:read', 'candidate:own:read'],
} as const;

export type AccountRoleKey = keyof typeof accountRoles;

export async function ensureAccountRole(key: AccountRoleKey) {
  return db.$transaction(async tx => {
    const role = await tx.role.upsert({
      where: { key },
      update: {},
      create: { key, name: key.replaceAll('_', ' ') },
    });
    for (const permissionKey of accountRoles[key]) {
      const permission = await tx.permission.upsert({
        where: { key: permissionKey },
        update: {},
        create: { key: permissionKey },
      });
      await tx.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      });
    }
    return role;
  });
}
