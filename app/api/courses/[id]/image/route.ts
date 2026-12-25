import { getServerSession } from 'next-auth';
import { NextRequest, NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';

const maxBytes = 6 * 1024 * 1024;

function detectImage(bytes: Buffer) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const image = await db.courseImage.findUnique({ where: { courseId: id }, select: { data: true, mimeType: true } });
  if (!image) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(image.data), { headers: { 'Content-Type': image.mimeType, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getServerSession(authOptions);
  try {
    await requirePermission(actor?.user.id, 'courses:write');
    const { id } = await params;
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'Choisis une image PNG, JPG ou WebP.' }, { status: 400 });
    if (file.size < 1 || file.size > maxBytes) return NextResponse.json({ error: 'L’image doit faire au maximum 6 Mo.' }, { status: 413 });
    const bytes = Buffer.from(await file.arrayBuffer());
    const mimeType = detectImage(bytes);
    if (!mimeType) return NextResponse.json({ error: 'Format non pris en charge. Utilise une image PNG, JPG ou WebP.' }, { status: 415 });
    const result = await db.$transaction(async tx => {
      const course = await tx.course.findUnique({ where: { id }, select: { id: true } });
      if (!course) throw Object.assign(new Error('Formation introuvable.'), { status: 404 });
      await tx.courseImage.upsert({ where: { courseId: id }, create: { courseId: id, mimeType, data: bytes, sizeBytes: bytes.length, updatedAt: new Date() }, update: { mimeType, data: bytes, sizeBytes: bytes.length, updatedAt: new Date() } });
      await tx.course.update({ where: { id }, data: { imageUrl: `/api/courses/${id}/image` } });
      await tx.auditLog.create({ data: { actorId: actor!.user.id, action: 'course.image.updated', entity: 'Course', entityId: id, metadata: { mimeType, sizeBytes: bytes.length } } });
      return { imageUrl: `/api/courses/${id}/image` };
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof Error && 'status' in error) return NextResponse.json({ error: error.message }, { status: Number(error.status) });
    return NextResponse.json({ error: 'Impossible d’enregistrer cette image.' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getServerSession(authOptions);
  try {
    await requirePermission(actor?.user.id, 'courses:write');
    const { id } = await params;
    await db.$transaction(async tx => {
      await tx.courseImage.deleteMany({ where: { courseId: id } });
      await tx.course.update({ where: { id }, data: { imageUrl: null } });
      await tx.auditLog.create({ data: { actorId: actor!.user.id, action: 'course.image.removed', entity: 'Course', entityId: id } });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Impossible de retirer cette image.' }, { status: 500 });
  }
}
