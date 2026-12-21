import { db } from '@/lib/db';

export type PermissionKey =
  | 'dashboard:read' | 'candidates:read' | 'candidates:write' | 'students:read' | 'students:write'
  | 'trainers:read' | 'trainers:write' | 'courses:read' | 'courses:write' | 'events:read' | 'events:write'
  | 'finance:read' | 'finance:write' | 'certificates:read' | 'certificates:write' | 'crm:read' | 'crm:write'
  | 'documents:read' | 'documents:write' | 'reports:read' | 'settings:write' | 'users:manage' | 'jobs:read'
  | 'jobs:write' | 'own:read' | 'partner:manage' | 'enrollments:manage' | 'schedules:read' | 'schedules:manage' | 'candidate:own:read';

export class AuthorizationError extends Error {
  readonly status = 403;
  constructor() {
    super('Accès non autorisé.');
    this.name = 'AuthorizationError';
  }
}

/** Toujours appeler depuis un composant serveur ou une route API, jamais depuis le client. */
export async function hasPermission(userId: string, permission: PermissionKey): Promise<boolean> {
  if (process.env.NODE_ENV === 'development' && process.env.AIB_DEMO_MODE === 'true' && userId === 'aib-local-demo-admin') return true;
  const assignment = await db.userRole.findFirst({
    where: { userId, user: { active: true }, role: { permissions: { some: { permission: { key: permission } } } } },
    select: { userId: true },
  });
  return assignment !== null;
}

export async function requirePermission(userId: string | undefined, permission: PermissionKey): Promise<void> {
  if (!userId || !(await hasPermission(userId, permission))) throw new AuthorizationError();
}
