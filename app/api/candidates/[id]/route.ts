import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';

const updateSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  email: z.union([z.string().trim().email().max(254),z.literal('')]).transform(x=>x?x.toLowerCase():null).optional(),
  phone: z.string().trim().max(32).optional().transform((x)=>x?x.replace(/[^\d+]/g,''):undefined).refine((x)=>!x||/^\+?\d{7,15}$/.test(x),'Numéro de téléphone invalide.'),
  city: z.string().trim().max(100).nullable().optional(),
  address: z.string().trim().max(191).nullable().optional(),
  country: z.string().trim().max(80).nullable().optional(),
  experience: z.string().trim().max(4000).nullable().optional(),
  internalNotes: z.string().trim().max(4000).nullable().optional(),
  status: z.enum(['NEW','CONTACTED','APPLICATION_IN_PROGRESS','APPLICATION_COMPLETE','ACCEPTED','ENROLLED','REJECTED','ARCHIVED']).optional(),
}).refine((value)=>Object.keys(value).length>0,'Aucune modification à enregistrer.');

export async function GET(_request:NextRequest,{params}:{params:Promise<{id:string}>}) {
  const session=await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id,'candidates:read');
    const {id}=await params;
    const candidate=await db.candidate.findUnique({where:{id},include:{user:{select:{email:true,active:true}},enrollments:{include:{course:true,payments:{orderBy:{createdAt:'desc'}},assignments:{include:{session:{include:{trainer:{include:{user:{select:{firstName:true,lastName:true}}}}}}}}}},assignments:{orderBy:{sessionDate:'desc'},include:{session:{include:{course:true,trainer:{include:{user:{select:{firstName:true,lastName:true}}}}}}}},documents:{orderBy:{uploadedAt:'desc'},select:{id:true,kind:true,fileName:true,mimeType:true,sizeBytes:true,uploadedAt:true}},activities:{orderBy:{occurredAt:'desc'}},student:{select:{studentNumber:true}}}});
    if(!candidate)return NextResponse.json({error:'Dossier introuvable.'},{status:404});
    const history=await db.auditLog.findMany({where:{entity:'Candidate',entityId:id},orderBy:{createdAt:'desc'},take:50,select:{action:true,createdAt:true,metadata:true}});
    return NextResponse.json({item:candidate,history});
  } catch(error) {
    if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});
    return NextResponse.json({error:'Impossible de charger ce dossier.'},{status:500});
  }
}

export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
  const session=await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id,'candidates:write');
    const {id}=await params;
    const parsed=updateSchema.safeParse(await request.json().catch(()=>null));
    if(!parsed.success)return NextResponse.json({error:'Vérifiez les champs du dossier.'},{status:400});
    const current=await db.candidate.findUnique({where:{id},select:{id:true,email:true,phone:true,status:true,userId:true}});
    if(!current)return NextResponse.json({error:'Dossier introuvable.'},{status:404});
    const update=parsed.data;
    if(current.userId&&update.email===null)return NextResponse.json({error:'Un compte de connexion doit conserver son adresse e-mail.'},{status:400});
    if(update.email||update.phone){
      const conflict=await db.candidate.findFirst({where:{id:{not:id},OR:[...(update.email?[{email:update.email}]:[]),...(update.phone?[{phone:update.phone}]:[])]},select:{id:true}});
      if(conflict)return NextResponse.json({error:'Une autre fiche utilise déjà cette adresse e-mail ou ce téléphone.'},{status:409});
    }
    const changedFields=Object.keys(update);
    const item=await db.$transaction(async(tx)=>{
      const saved=await tx.candidate.update({where:{id},data:update});
      if(current.userId){
        await tx.user.update({where:{id:current.userId},data:{...(update.firstName?{firstName:update.firstName}:{}),...(update.lastName?{lastName:update.lastName}:{}),...(update.firstName||update.lastName?{name:`${update.firstName||saved.firstName} ${update.lastName||saved.lastName}`}:{ }),...(update.email?{email:update.email}:{}),...(update.phone?{phone:update.phone}:{})}});
      }
      await tx.auditLog.create({data:{actorId:session!.user.id,action:update.status==='ARCHIVED'?'candidate.archived':'candidate.updated',entity:'Candidate',entityId:id,metadata:{changedFields,previousStatus:current.status,newStatus:saved.status}}});
      return saved;
    });
    return NextResponse.json({item});
  } catch(error){
    if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});
    if(typeof error==='object'&&error&&'code'in error&&error.code==='P2002')return NextResponse.json({error:'Une autre fiche utilise déjà cette adresse e-mail ou ce téléphone.'},{status:409});
    return NextResponse.json({error:'Impossible d’enregistrer les modifications.'},{status:500});
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  try {
    await requirePermission(session?.user.id, 'candidates:write');
    const { id } = await params;
    const candidate = await db.candidate.findUnique({
      where: { id },
      include: { enrollments: { select: { id: true } } },
    });
    if (!candidate) return NextResponse.json({ error: 'Dossier candidate introuvable.' }, { status: 404 });

    await db.$transaction(async tx => {
      const enrollmentIds = candidate.enrollments.map(enrollment => enrollment.id);
      if (enrollmentIds.length) {
        const payments = await tx.payment.findMany({ where: { enrollmentId: { in: enrollmentIds } }, select: { id: true } });
        const paymentIds = payments.map(payment => payment.id);
        if (paymentIds.length) {
          await tx.auditLog.deleteMany({ where: { paymentId: { in: paymentIds } } });
          await tx.payment.deleteMany({ where: { id: { in: paymentIds } } });
        }
        await tx.invoice.deleteMany({ where: { enrollmentId: { in: enrollmentIds } } });
        await tx.evaluation.deleteMany({ where: { enrollmentId: { in: enrollmentIds } } });
        await tx.sessionAssignment.deleteMany({ where: { enrollmentId: { in: enrollmentIds } } });
        await tx.attendance.deleteMany({ where: { enrollmentId: { in: enrollmentIds } } });
        await tx.enrollment.deleteMany({ where: { id: { in: enrollmentIds } } });
      }
      if (candidate.userId) await tx.user.update({ where: { id: candidate.userId }, data: { active: false } });
      await tx.auditLog.create({ data: { actorId: session!.user.id, action: 'candidate.deleted', entity: 'Candidate', entityId: id, metadata: { enrollmentsRemoved: enrollmentIds.length } } });
      await tx.candidate.delete({ where: { id } });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Candidate deletion failed:', error);
    return NextResponse.json({ error: 'Impossible de supprimer ce dossier candidate et ses données liées.' }, { status: 500 });
  }
}
