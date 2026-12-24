import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';

const password = z.string().min(16, 'Le mot de passe doit contenir au moins 16 caractères.').max(128).refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'Le mot de passe dépasse la limite de sécurité de 72 octets.');

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getServerSession(authOptions);
  try {
    await requirePermission(actor?.user.id, 'candidates:write');
    const { id } = await params;
    const input = z.object({ password }).safeParse(await request.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: input.error.issues[0]?.message || 'Mot de passe invalide.' }, { status: 400 });
    const candidate = await db.candidate.findUnique({ where: { id }, select: { id: true, firstName: true, lastName: true, email: true, phone: true, userId: true } });
    if (!candidate) return NextResponse.json({ error: 'Dossier candidate introuvable.' }, { status: 404 });
    if (!candidate.email) return NextResponse.json({ error: 'Ajoute une adresse e-mail au dossier avant de créer son accès.' }, { status: 400 });
    if (candidate.userId) return NextResponse.json({ error: 'Un compte existe déjà pour cette candidate.' }, { status: 409 });
    const [role, passwordHash] = await Promise.all([
      db.role.findUnique({ where: { key: 'STUDENT' }, select: { id: true } }),
      bcrypt.hash(input.data.password, 12),
    ]);
    if (!role) return NextResponse.json({ error: 'Le rôle candidate manque. Lance le seed des rôles.' }, { status: 503 });
    const account = await db.$transaction(async tx => {
      const user = await tx.user.create({ data: { email: candidate.email!, firstName: candidate.firstName, lastName: candidate.lastName, name: `${candidate.firstName} ${candidate.lastName}`, phone: candidate.phone, passwordHash, roles: { create: { roleId: role.id } } } });
      await tx.candidate.update({ where: { id }, data: { userId: user.id } });
      await tx.auditLog.create({ data: { actorId: actor!.user.id, action: 'candidate.account.created', entity: 'Candidate', entityId: id, metadata: { email: user.email } } });
      return { email: user.email, active: user.active };
    });
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002') return NextResponse.json({ error: 'Cette adresse e-mail est déjà utilisée par un autre compte.' }, { status: 409 });
    return NextResponse.json({ error: 'Impossible de créer le compte candidate.' }, { status: 500 });
  }
}

const updateSchema = z.object({ active: z.boolean().optional(), password: password.optional() }).refine(value => value.active !== undefined || value.password !== undefined, 'Aucun changement fourni.');

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getServerSession(authOptions);
  try {
    await requirePermission(actor?.user.id, 'candidates:write');
    const { id } = await params;
    const input = updateSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: input.error.issues[0]?.message || 'Modification invalide.' }, { status: 400 });
    const candidate = await db.candidate.findUnique({ where: { id }, select: { userId: true } });
    if (!candidate?.userId) return NextResponse.json({ error: 'Aucun compte n’est lié à ce dossier.' }, { status: 404 });
    const data = { ...(input.data.active !== undefined ? { active: input.data.active } : {}), ...(input.data.password ? { passwordHash: await bcrypt.hash(input.data.password, 12) } : {}) };
    const user = await db.$transaction(async tx => {
      const updated = await tx.user.update({ where: { id: candidate.userId! }, data });
      await tx.auditLog.create({ data: { actorId: actor!.user.id, action: input.data.active === false ? 'candidate.account.disabled' : input.data.active === true ? 'candidate.account.enabled' : 'candidate.account.password_reset', entity: 'Candidate', entityId: id } });
      return { email: updated.email, active: updated.active };
    });
    return NextResponse.json({ account: user });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Impossible de modifier le compte candidate.' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getServerSession(authOptions);
  try {
    await requirePermission(actor?.user.id, 'candidates:write');
    const { id } = await params;
    const candidate = await db.candidate.findUnique({ where: { id }, select: { userId: true } });
    if (!candidate?.userId) return NextResponse.json({ error: 'Aucun compte n’est lié à ce dossier.' }, { status: 404 });
    await db.$transaction(async tx => {
      await tx.user.delete({ where: { id: candidate.userId! } });
      await tx.auditLog.create({ data: { actorId: actor!.user.id, action: 'candidate.account.deleted', entity: 'Candidate', entityId: id } });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Impossible de supprimer le compte candidate.' }, { status: 500 });
  }
}
