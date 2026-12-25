import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';
import {createBookedAssignment,SessionBookingError} from '@/lib/session-booking';

const inputSchema = z.object({
  candidateId: z.string().cuid().optional(),address:z.string().trim().min(3).max(191).optional(),
  firstName: z.string().trim().max(80).optional(),lastName: z.string().trim().max(80).optional(),
  email: z.union([z.string().trim().email().max(254),z.literal('')]).optional().transform(value=>value?value.toLowerCase():undefined),phone: z.string().trim().max(32).optional().transform(value=>value?value.replace(/[^\d+]/g,''):undefined).refine(value=>!value||/^\+?\d{7,15}$/.test(value),'Téléphone invalide.'),country: z.string().trim().max(80).optional(),city: z.string().trim().max(100).optional(),registrationDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value=>{const parsed=new Date(`${value}T00:00:00.000Z`);return !Number.isNaN(parsed.valueOf())&&parsed.toISOString().slice(0,10)===value},'Date invalide.').optional(),
  courseId: z.string().cuid(),deliveryMode:z.enum(['IN_PERSON','ONLINE']).default('IN_PERSON'),initialPayment: z.coerce.number().min(0).max(1_000_000).default(0),method: z.enum(['CASH','BANK_TRANSFER','CARD','OTHER']).default('CASH'),
}).refine(value=>value.candidateId||Boolean(value.firstName&&value.lastName&&value.phone&&value.address),{message:'Renseigne une candidate ou les coordonnées obligatoires.'});

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'enrollments:manage');
    const input = inputSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: 'Candidate ou formation invalide. Pour une nouvelle candidate, renseigne prénom, nom, téléphone et adresse.' }, { status: 400 });
    const data=input.data;
    const course=await db.course.findUnique({where:{id:data.courseId},select:{id:true,title:true,price:true,currency:true,status:true}});
    if(!course||course.status!=='PUBLISHED')return NextResponse.json({error:'Formation indisponible.'},{status:404});
    if(data.initialPayment>Number(course.price))return NextResponse.json({error:'Le versement initial dépasse le tarif de la formation.'},{status:400});
    const enrollment=await db.$transaction(async tx=>{
      const candidate=data.candidateId
        ? await tx.candidate.findUnique({where:{id:data.candidateId},select:{id:true,userId:true,firstName:true,lastName:true}})
        : await tx.candidate.create({data:{firstName:data.firstName!,lastName:data.lastName!,email:data.email||null,phone:data.phone!,address:data.address!,country:data.country||null,city:data.city||null,ownerId:session!.user.id,status:'ENROLLED'}});
      if(!candidate)throw Object.assign(new Error('Candidate introuvable.'),{status:404});
      const existing=await tx.enrollment.findFirst({where:{candidateId:candidate.id,courseId:course.id,status:{notIn:['CANCELLED','REJECTED','WITHDRAWN']}},select:{id:true}});
      if(existing)throw Object.assign(new Error('Cette candidate est déjà inscrite à cette formation.'),{status:409});
      const created=await tx.enrollment.create({data:{candidateId:candidate.id,courseId:course.id,deliveryMode:data.deliveryMode,priceAtEnrollment:course.price,currency:course.currency,status:'APPROVED',...(data.registrationDate?{enrolledAt:new Date(`${data.registrationDate}T12:00:00.000Z`)}:{})}});
      const invoice=await tx.invoice.create({data:{number:`AIB-${new Date().getFullYear()}-${created.id.slice(-8).toUpperCase()}`,enrollmentId:created.id,amount:course.price,currency:course.currency}});
      if(data.initialPayment>0)await tx.payment.create({data:{enrollmentId:created.id,amount:data.initialPayment,currency:course.currency,method:data.method,status:data.initialPayment>=Number(course.price)?'PAID':'PARTIAL',paidAt:new Date(),reference:`PAY-${created.id.slice(-9).toUpperCase()}`}});
      let autoAssignment=null;const sessions=await tx.employmentSession.findMany({where:{courseId:course.id,deliveryMode:data.deliveryMode,status:'AVAILABLE',sessionDate:{gte:new Date(new Date().toISOString().slice(0,10))}},include:{assignments:{where:{status:{in:['CONFIRMED','ATTENDED','ABSENT']}},select:{id:true}}},orderBy:[{sessionDate:'asc'},{slot:'asc'}],take:60});for(const slot of sessions){if(slot.assignments.length>=6)continue;try{autoAssignment=await createBookedAssignment(tx,{sessionId:slot.id,candidateId:candidate.id,enrollmentId:created.id});break;}catch(error){if(error instanceof SessionBookingError)continue;throw error;}}
      if(data.candidateId)await tx.candidate.update({where:{id:candidate.id},data:{status:'ENROLLED'}});
      await tx.auditLog.createMany({data:[...(data.candidateId?[]:[{actorId:session!.user.id,action:'candidate.created',entity:'Candidate',entityId:candidate.id}]),{actorId:session!.user.id,action:'enrollment.approved',entity:'Enrollment',entityId:created.id,metadata:{candidateId:candidate.id,courseId:course.id,invoiceNumber:invoice.number}}]});
      if(candidate.userId)await tx.notification.create({data:{userId:candidate.userId,title:'Inscription confirmée',body:`Votre inscription à « ${course.title} » a été approuvée.`}});
      return {...created,invoiceNumber:invoice.number,autoAssigned:Boolean(autoAssignment),candidate:{id:candidate.id,firstName:candidate.firstName,lastName:candidate.lastName}};
    },{isolationLevel:'Serializable'});
    return NextResponse.json({item:enrollment},{status:201});
  } catch (error) {
    if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});
    if(error instanceof Error&&'status'in error)return NextResponse.json({error:error.message},{status:Number(error.status)});
    if(typeof error==='object'&&error&&'code'in error&&error.code==='P2002')return NextResponse.json({error:'Cette adresse e-mail ou cette inscription existe déjà.'},{status:409});
    if(typeof error==='object'&&error&&'code'in error&&error.code==='P2034')return NextResponse.json({error:'Inscription concurrente détectée. Réessayez.'},{status:409});
    return NextResponse.json({error:'Impossible de créer l’inscription.'},{status:500});
  }
}
