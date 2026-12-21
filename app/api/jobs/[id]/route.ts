import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError,requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';

const patchSchema=z.object({active:z.boolean().optional(),deadline:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),openings:z.number().int().min(1).max(10000).optional(),salary:z.string().trim().max(100).nullable().optional(),location:z.string().trim().max(160).nullable().optional(),contractType:z.string().trim().max(80).nullable().optional(),sector:z.string().trim().max(100).nullable().optional(),skills:z.array(z.string().trim().min(1).max(80)).max(40).optional()}).refine(value=>Object.keys(value).length>0);

export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}){
  const session=await getServerSession(authOptions);
  try{
    await requirePermission(session?.user.id,'jobs:write');
    const {id}=await params;
    const parsed=patchSchema.safeParse(await request.json().catch(()=>null));
    if(!parsed.success)return NextResponse.json({error:'Vérifie les changements de l’offre.'},{status:400});
    const current=await db.jobOffer.findUnique({where:{id},select:{id:true,openings:true}});
    if(!current)return NextResponse.json({error:'Offre introuvable.'},{status:404});
    if(parsed.data.openings!==undefined){const hired=await db.jobApplication.count({where:{offerId:id,status:'HIRED'}});if(parsed.data.openings<hired)return NextResponse.json({error:`Il y a déjà ${hired} personne(s) recrutée(s); le nombre de postes ne peut pas être inférieur.`},{status:409});}
    const data={...parsed.data,deadline:parsed.data.deadline===undefined?undefined:parsed.data.deadline?new Date(`${parsed.data.deadline}T23:59:59.999Z`):null};
    const item=await db.$transaction(async tx=>{const saved=await tx.jobOffer.update({where:{id},data});await tx.auditLog.create({data:{actorId:session!.user.id,action:'job.offer.updated',entity:'JobOffer',entityId:id,metadata:{changedFields:Object.keys(parsed.data)}}});return saved;},{isolationLevel:'Serializable'});
    return NextResponse.json({item});
  }catch(error){if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});if(typeof error==='object'&&error&&'code'in error&&error.code==='P2025')return NextResponse.json({error:'Offre introuvable.'},{status:404});return NextResponse.json({error:'Impossible de modifier cette offre.'},{status:500});}
}
