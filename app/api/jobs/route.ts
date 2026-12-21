import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';
import { getOfferAvailability } from '@/lib/employment';
import { jsonStringArray } from '@/lib/json-string-array';

const offerSchema=z.object({
  companyName:z.string().trim().min(2).max(120),title:z.string().trim().min(3).max(140),sector:z.string().trim().max(100).optional(),
  description:z.string().trim().min(5).max(8000),location:z.string().trim().max(160).optional(),contractType:z.string().trim().max(80).optional(),
  salary:z.string().trim().max(100).optional(),openings:z.number().int().min(1).max(10000),skills:z.array(z.string().trim().min(1).max(80)).max(40),
  deadline:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),active:z.boolean().default(true),
});

export async function GET(request:NextRequest){
  const session=await getServerSession(authOptions);
  try{
    await requirePermission(session?.user.id,'jobs:read');
    const q=request.nextUrl.searchParams.get('q')?.trim().slice(0,120);
    const sector=request.nextUrl.searchParams.get('sector')?.trim();
    const rows=await db.jobOffer.findMany({where:{...(sector?{sector}:{}),...(q?{OR:[{title:{contains:q}},{location:{contains:q}},{company:{name:{contains:q}}}]}:{})},take:500,orderBy:[{active:'desc'},{deadline:'asc'},{createdAt:'desc'}],include:{company:true,applications:{orderBy:{appliedAt:'desc'},include:{student:{include:{user:{select:{firstName:true,lastName:true,email:true}}}}}},_count:{select:{applications:true}}}});
    return NextResponse.json({items:rows.map(row=>{const hiredCount=row.applications.filter(a=>a.status==='HIRED').length;return {id:row.id,title:row.title,company:row.company.name,companyId:row.companyId,sector:row.sector||'',description:row.description,location:row.location||'',contractType:row.contractType||'',salary:row.salary||'',openings:row.openings,skills:jsonStringArray(row.skills),deadline:row.deadline?.toISOString().slice(0,10)||'',active:row.active,createdAt:row.createdAt.toISOString(),applicationCount:row._count.applications,hiredCount,...getOfferAvailability({active:row.active,deadline:row.deadline,openings:row.openings,hiredCount}),applications:row.applications.map(a=>({id:a.id,name:a.student.user?`${a.student.user.firstName} ${a.student.user.lastName}`:a.student.studentNumber,email:a.student.user?.email||'',status:a.status,appliedAt:a.appliedAt.toISOString(),interviewAt:a.interviewAt?.toISOString().slice(0,16)||'',feedback:a.feedback||''}))}})});
  }catch(error){if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});return NextResponse.json({error:'Impossible de charger le registre Emploi.'},{status:500});}
}

export async function POST(request:NextRequest){
  const session=await getServerSession(authOptions);
  try{
    await requirePermission(session?.user.id,'jobs:write');
    const input=offerSchema.safeParse(await request.json().catch(()=>null));
    if(!input.success)return NextResponse.json({error:'Vérifie les champs de l’offre.'},{status:400});
    const data=input.data;
    const offer=await db.$transaction(async tx=>{
      const company=await tx.company.findFirst({where:{name:{equals:data.companyName}},orderBy:{createdAt:'asc'}})||await tx.company.create({data:{name:data.companyName}});
      const created=await tx.jobOffer.create({data:{companyId:company.id,title:data.title,sector:data.sector||null,description:data.description,location:data.location||null,contractType:data.contractType||null,salary:data.salary||null,openings:data.openings,skills:data.skills,deadline:data.deadline?new Date(`${data.deadline}T23:59:59.999Z`):null,active:data.active},include:{company:true}});
      await tx.auditLog.create({data:{actorId:session!.user.id,action:'job.offer.created',entity:'JobOffer',entityId:created.id,metadata:{companyId:company.id,title:created.title}}});
      return created;
    });
    return NextResponse.json({item:offer},{status:201});
  }catch(error){if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});return NextResponse.json({error:'Impossible de créer cette offre.'},{status:500});}
}
