import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { requirePermission, AuthorizationError } from '@/lib/authz';
import { db } from '@/lib/db';
import {createBookedAssignment,SessionBookingError} from '@/lib/session-booking';

const createSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.union([z.string().trim().email().max(254),z.literal('')]).optional().transform(value=>value?value.toLowerCase():undefined),
  phone: z.string().trim().min(7).max(32).transform(value=>value.replace(/[^\d+]/g,'')).refine(value=>/^\+?\d{7,15}$/.test(value),'Numéro de téléphone invalide.'),
  address: z.string().trim().min(3).max(191),
  country: z.string().trim().max(80).optional().transform((value) => value || undefined),
  city: z.string().trim().max(100).optional().transform((value) => value || undefined),
  courseId: z.union([z.string().cuid(), z.literal('')]).optional().transform(value => value || undefined),
  deliveryMode:z.enum(['IN_PERSON','ONLINE']).default('IN_PERSON'),
  initialPayment: z.coerce.number().min(0).max(1_000_000).default(0),
  method: z.enum(['CASH','BANK_TRANSFER','CARD','OTHER']).default('CASH'),
});

function forbidden(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
  return null;
}

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'candidates:read');
    const params = request.nextUrl.searchParams;
    const page = Math.max(1, Math.min(10000, Number(params.get('page')) || 1));
    const pageSize = Math.max(1, Math.min(50, Number(params.get('pageSize')) || 10));
    const query = params.get('q')?.trim().slice(0, 120);
    const status = params.get('status');
    const allowedStatuses = ['NEW', 'CONTACTED', 'APPLICATION_IN_PROGRESS', 'APPLICATION_COMPLETE', 'ACCEPTED', 'ENROLLED', 'REJECTED', 'ARCHIVED'] as const;
    if (status && !allowedStatuses.includes(status as typeof allowedStatuses[number])) {
      return NextResponse.json({ error: 'Statut de candidature invalide.' }, { status: 400 });
    }
    const where = {
      ...(query ? { OR: [
        { firstName: { contains: query } },
        { lastName: { contains: query } },
        { email: { contains: query } },
      ] } : {}),
      ...(status && allowedStatuses.includes(status as typeof allowedStatuses[number]) ? { status: status as typeof allowedStatuses[number] } : {}),
    };
    const [items, total] = await db.$transaction([
      db.candidate.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize, include: { enrollments: { where: { status: { notIn: ['CANCELLED', 'REJECTED', 'WITHDRAWN'] } }, include: { course: { select: { id: true, title: true } }, payments: { where: { status: { in: ['PAID','PARTIAL'] } } } } } } }),
      db.candidate.count({ where }),
    ]);
    return NextResponse.json({ items, page, pageSize, total, pages: Math.ceil(total / pageSize) });
  } catch (error) {
    const response = forbidden(error);
    if (response) return response;
    return NextResponse.json({ error: 'Impossible de charger les candidatures.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'candidates:write');
    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > 16_000) return NextResponse.json({ error: 'Requête trop volumineuse.' }, { status: 413 });
    let body: unknown;
    try { body = await request.json(); } catch { return NextResponse.json({ error: 'Corps de requête invalide.' }, { status: 400 }); }
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Vérifiez les champs du formulaire.' }, { status: 400 });
    const { courseId, deliveryMode, initialPayment, method, ...data } = parsed.data;
    const course = courseId ? await db.course.findUnique({ where: { id: courseId }, select: { id: true, status: true, price: true, currency: true } }) : null;
    if (courseId && (!course || course.status !== 'PUBLISHED')) return NextResponse.json({ error: 'Formation indisponible.' }, { status: 400 });
    if(!course&&initialPayment>0)return NextResponse.json({error:'Choisis une formation pour enregistrer un versement.'},{status:400});
    if(course&&initialPayment>Number(course.price))return NextResponse.json({error:'Le versement initial dépasse le tarif de la formation.'},{status:400});
    const existing = await db.candidate.findFirst({ where: { OR: [...(data.email?[{email:data.email}]:[]),{phone:data.phone}] }, select: { id: true } });
    if (existing) return NextResponse.json({ error: 'Une fiche existe déjà avec cette adresse e-mail ou ce numéro de téléphone.' }, { status: 409 });

    const candidate = await db.$transaction(async (tx) => {
      const created = await tx.candidate.create({data:{...data,email:data.email||null,ownerId:session!.user.id,status:course?'ENROLLED':'NEW'}});
      if(course){const enrollment=await tx.enrollment.create({data:{candidateId:created.id,courseId:course.id,deliveryMode,status:'APPROVED',priceAtEnrollment:course.price,currency:course.currency}});await tx.invoice.create({data:{number:`AIB-${new Date().getFullYear()}-${enrollment.id.slice(-8).toUpperCase()}`,enrollmentId:enrollment.id,amount:course.price,currency:course.currency}});if(initialPayment>0)await tx.payment.create({data:{enrollmentId:enrollment.id,amount:initialPayment,currency:course.currency,method,status:initialPayment>=Number(course.price)?'PAID':'PARTIAL',paidAt:new Date(),reference:`PAY-${enrollment.id.slice(-9).toUpperCase()}`}});const sessions=await tx.employmentSession.findMany({where:{courseId:course.id,deliveryMode,status:'AVAILABLE',sessionDate:{gte:new Date(new Date().toISOString().slice(0,10))}},include:{assignments:{where:{status:{in:['CONFIRMED','ATTENDED','ABSENT']}},select:{id:true}}},orderBy:[{sessionDate:'asc'},{slot:'asc'}],take:60});for(const slot of sessions){if(slot.assignments.length>=6)continue;try{await createBookedAssignment(tx,{sessionId:slot.id,candidateId:created.id,enrollmentId:enrollment.id});break;}catch(error){if(error instanceof SessionBookingError)continue;throw error;}}}
      await tx.auditLog.createMany({ data: [
        { actorId: session!.user.id, action: 'candidate.created', entity: 'Candidate', entityId: created.id },
        ...(course ? [{ actorId: session!.user.id, action: 'enrollment.approved', entity: 'Candidate', entityId: created.id, metadata: { courseId: course.id } }] : []),
      ] });
      return created;
    });
    return NextResponse.json({ item: candidate }, { status: 201 });
  } catch (error) {
    const response = forbidden(error);
    if (response) return response;
    if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002') return NextResponse.json({ error: 'Une candidate ou cette coordonnée existe déjà.' }, { status: 409 });
    return NextResponse.json({ error: 'Impossible de créer la fiche candidate.' }, { status: 500 });
  }
}
