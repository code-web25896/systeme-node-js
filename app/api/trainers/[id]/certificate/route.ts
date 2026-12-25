import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';
import { jsonStringArray } from '@/lib/json-string-array';
import { buildTrainerWorkCertificate } from '@/lib/trainer-pdf';

function safeFilePart(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'formatrice';
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'trainers:read');
    const { id } = await params;
    const trainer = await db.trainer.findUnique({ where: { id }, include: { user: true } });
    if (!trainer?.user) return NextResponse.json({ error: 'Formatrice introuvable.' }, { status: 404 });
    const bytes = await buildTrainerWorkCertificate({
      firstName: trainer.user.firstName,
      lastName: trainer.user.lastName,
      email: trainer.user.email,
      phone: trainer.user.phone,
      country: trainer.country,
      specialties: jsonStringArray(trainer.specialties),
      createdAt: trainer.createdAt,
      active: trainer.user.active,
    });
    const filename = `attestation-travail-${safeFilePart(trainer.user.lastName)}-${safeFilePart(trainer.user.firstName)}.pdf`;
    return new NextResponse(new Uint8Array(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Impossible de générer l’attestation de travail.' }, { status: 500 });
  }
}
