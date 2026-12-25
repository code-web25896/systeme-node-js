import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';

const schema = z.object({
  title: z.string().trim().min(3).max(140), category: z.string().trim().min(2).max(100),
  description: z.string().trim().min(8).max(8000), imageUrl: z.union([z.string().trim().url().max(191), z.string().trim().regex(/^\/api\/courses\/[a-z0-9]+\/image$/i).max(191), z.literal('')]).optional(),
  price: z.coerce.number().positive().max(1_000_000), durationHours: z.coerce.number().int().positive().max(5000).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']), trainerIds: z.array(z.string().cuid()).max(50).default([]),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getServerSession(authOptions);
  try {
    await requirePermission(actor?.user.id, 'courses:write');
    const { id } = await params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Vérifie les informations de la formation.' }, { status: 400 });
    const value = parsed.data;
    const item = await db.$transaction(async tx => {
      if (value.trainerIds.length) {
        const count = await tx.trainer.count({ where: { id: { in: value.trainerIds }, user: { is: { active: true } } } });
        if (count !== new Set(value.trainerIds).size) throw Object.assign(new Error('Une formatrice sélectionnée n’est pas active.'), { status: 409 });
      }
      const current = await tx.course.findUnique({ where: { id }, select: { id: true } });
      if (!current) throw Object.assign(new Error('Formation introuvable.'), { status: 404 });
      await tx.courseTrainer.deleteMany({ where: { courseId: id } });
      const saved = await tx.course.update({ where: { id }, data: {
        title: value.title, category: value.category, description: value.description, imageUrl: value.imageUrl || null,
        price: value.price, durationHours: value.durationHours || null, status: value.status,
        trainers: { create: value.trainerIds.map(trainerId => ({ trainer: { connect: { id: trainerId } } })) },
      } });
      await tx.auditLog.create({ data: { actorId: actor!.user.id, action: 'course.updated', entity: 'Course', entityId: id, metadata: { title: saved.title, status: saved.status } } });
      return saved;
    });
    return NextResponse.json({ item });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof Error && 'status' in error) return NextResponse.json({ error: error.message }, { status: Number(error.status) });
    return NextResponse.json({ error: 'Impossible de modifier cette formation.' }, { status: 500 });
  }
}
