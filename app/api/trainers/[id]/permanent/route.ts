import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'trainers:write');
    const { id } = await params;
    const trainer = await db.trainer.findUnique({ where: { id }, select: { id: true, userId: true } });
    if (!trainer) return NextResponse.json({ error: 'Fiche formatrice introuvable.' }, { status: 404 });

    await db.$transaction(async tx => {
      await tx.auditLog.create({ data: { actorId: session!.user.id, action: 'trainer.deleted', entity: 'Trainer', entityId: id } });
      await tx.sessionAssignment.deleteMany({ where: { session: { trainerId: id } } });
      await tx.employmentSession.deleteMany({ where: { trainerId: id } });
      if (trainer.userId) await tx.user.update({ where: { id: trainer.userId }, data: { active: false } });
      await tx.trainer.delete({ where: { id } });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Trainer deletion failed:', error);
    return NextResponse.json({ error: 'Impossible de supprimer cette formatrice et ses séances liées.' }, { status: 500 });
  }
}
