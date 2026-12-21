import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';
import { makeXlsx } from '@/lib/xlsx';

export async function GET() {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'candidates:read');
    const count = await db.candidate.count();
    if (count > 5000) return NextResponse.json({ error: 'Limitez l’export à 5 000 dossiers par fichier.' }, { status: 413 });
    const candidates = await db.candidate.findMany({ orderBy: { createdAt: 'desc' }, take: 5000 });
    const bytes = makeXlsx('Candidates', ['Prénom', 'Nom', 'E-mail', 'Téléphone', 'Adresse', 'Pays', 'Ville', 'Statut', 'Créée le'], candidates.map((item) => [item.firstName, item.lastName, item.email || '', item.phone || '', item.address || '', item.country || '', item.city || '', item.status, item.createdAt.toISOString()]));
    const payload = new Uint8Array(bytes.byteLength);
    payload.set(bytes);
    return new NextResponse(payload.buffer, { headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="candidates-aib.xlsx"',
      'Cache-Control': 'private, no-store',
    } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Impossible de générer l’export.' }, { status: 500 });
  }
}
