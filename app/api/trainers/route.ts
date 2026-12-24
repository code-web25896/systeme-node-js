import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError,requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';

const schema=z.object({firstName:z.string().trim().min(1).max(80),lastName:z.string().trim().min(1).max(80),email:z.string().trim().email().max(254).transform(x=>x.toLowerCase()),password:z.string().min(16).max(128).refine(value=>Buffer.byteLength(value,'utf8')<=72,'Le mot de passe dépasse 72 octets.'),phone:z.string().trim().max(32).optional(),country:z.string().trim().max(80).optional(),specialties:z.array(z.string().trim().min(1).max(80)).max(40).default([]),languages:z.array(z.string().trim().min(1).max(80)).max(20).default([]),courseIds:z.array(z.string().cuid()).max(100).default([])});
export async function POST(request:NextRequest){
 const session=await getServerSession(authOptions);
 try{
  await requirePermission(session?.user.id,'trainers:write');const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:'Vérifie les coordonnées de la formatrice.'},{status:400});const input=parsed.data;
  const role=await db.role.findUnique({where:{key:'TRAINER'},select:{id:true}});if(!role)return NextResponse.json({error:'Rôle formatrice absent. Lance le seed des rôles.'},{status:503});
  const passwordHash=await bcrypt.hash(input.password,12);
  const item=await db.$transaction(async tx=>{const user=await tx.user.create({data:{firstName:input.firstName,lastName:input.lastName,name:`${input.firstName} ${input.lastName}`,email:input.email,phone:input.phone||null,passwordHash,roles:{create:{roleId:role.id}},trainer:{create:{country:input.country||null,specialties:input.specialties,languages:input.languages,courses:{create:input.courseIds.map(courseId=>({course:{connect:{id:courseId}}}))}}}},include:{trainer:true}});await tx.auditLog.create({data:{actorId:session!.user.id,action:'trainer.created',entity:'Trainer',entityId:user.trainer!.id,metadata:{email:user.email,courseIds:input.courseIds,accountCreated:true}}});return user.trainer!;});
  return NextResponse.json({item},{status:201});
 }catch(error){if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});if(typeof error==='object'&&error&&'code'in error&&error.code==='P2002')return NextResponse.json({error:'Cette adresse e-mail est déjà utilisée.'},{status:409});return NextResponse.json({error:'Impossible de créer la fiche formatrice.'},{status:500});}
}
