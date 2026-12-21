import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError,requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';

const schema=z.object({status:z.enum(['RECEIVED','SHORTLISTED','INTERVIEW','SELECTED','HIRED','REJECTED']).optional(),interviewAt:z.string().datetime().nullable().optional(),feedback:z.string().trim().max(4000).nullable().optional()}).refine(value=>Object.keys(value).length>0);

export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}){
  const session=await getServerSession(authOptions);
  try{
    await requirePermission(session?.user.id,'jobs:write');
    const {id}=await params;
    const parsed=schema.safeParse(await request.json().catch(()=>null));
    if(!parsed.success)return NextResponse.json({error:'Vérifie le statut et les informations de l’entretien.'},{status:400});
    const item=await db.$transaction(async tx=>{
      const current=await tx.jobApplication.findUnique({where:{id},select:{offerId:true,status:true}});
      if(!current)throw Object.assign(new Error('Candidature introuvable.'),{status:404});
      await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM JobOffer WHERE id = ${current.offerId} FOR UPDATE`;
      const offer=await tx.jobOffer.findUniqueOrThrow({where:{id:current.offerId},select:{openings:true}});
      if(parsed.data.status==='HIRED'&&current.status!=='HIRED'){
        const count=await tx.jobApplication.count({where:{offerId:current.offerId,status:'HIRED'}});
        if(count>=offer.openings)throw Object.assign(new Error('Tous les postes disponibles sont déjà pourvus.'),{status:409});
      }
      const updated=await tx.jobApplication.update({where:{id},data:{...parsed.data,interviewAt:parsed.data.interviewAt===undefined?undefined:parsed.data.interviewAt?new Date(parsed.data.interviewAt):null}});
      await tx.auditLog.create({data:{actorId:session!.user.id,action:'job.application.updated',entity:'JobApplication',entityId:id,metadata:{offerId:current.offerId,previousStatus:current.status,status:updated.status}}});
      return updated;
    },{isolationLevel:'Serializable'});
    return NextResponse.json({item});
  }catch(error){if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});if(error instanceof Error&&'status'in error)return NextResponse.json({error:error.message},{status:Number(error.status)});return NextResponse.json({error:'Impossible de modifier cette candidature.'},{status:500});}
}
