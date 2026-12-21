import {NextRequest,NextResponse} from 'next/server';
import {getServerSession} from 'next-auth';
import {z} from 'zod';
import {authOptions} from '@/lib/auth-options';
import {AuthorizationError,requirePermission} from '@/lib/authz';
import {db} from '@/lib/db';
const schema=z.object({amount:z.coerce.number().positive().max(1_000_000),method:z.enum(['CASH','BANK_TRANSFER','CARD','OTHER'])});
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const session=await getServerSession(authOptions);
 try{
  await requirePermission(session?.user.id,'finance:write');const{id}=await params;const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:'Entre un montant positif et un mode de paiement.'},{status:400});
  const payment=await db.$transaction(async tx=>{
   await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM Enrollment WHERE id = ${id} FOR UPDATE`;
   const enrollment=await tx.enrollment.findUnique({where:{id},include:{candidate:true,course:true,payments:{where:{status:{in:['PAID','PARTIAL']}}}}});if(!enrollment)throw Object.assign(new Error('Inscription introuvable.'),{status:404});
   const paid=enrollment.payments.reduce((total,item)=>total+Number(item.amount),0);const remaining=Number(enrollment.priceAtEnrollment)-paid;if(parsed.data.amount>remaining+0.0001)throw Object.assign(new Error(`Le solde restant est de ${Math.max(remaining,0).toFixed(3)} ${enrollment.currency}.`),{status:409});
   const created=await tx.payment.create({data:{enrollmentId:id,amount:parsed.data.amount,currency:enrollment.currency,method:parsed.data.method,status:parsed.data.amount>=remaining-0.0001?'PAID':'PARTIAL',paidAt:new Date(),reference:`PAY-${crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase()}`}});
   const invoice=await tx.invoice.findFirst({where:{enrollmentId:id},orderBy:{issuedAt:'desc'}});if(!invoice)await tx.invoice.create({data:{number:`AIB-${new Date().getFullYear()}-${id.slice(-8).toUpperCase()}`,enrollmentId:id,amount:enrollment.priceAtEnrollment,currency:enrollment.currency}});
   await tx.auditLog.create({data:{actorId:session!.user.id,action:'payment.recorded',entity:'Payment',entityId:created.id,metadata:{enrollmentId:id,amount:created.amount.toString(),candidateId:enrollment.candidateId}}});return created;
  },{isolationLevel:'Serializable'});
  return NextResponse.json({item:payment},{status:201});
 }catch(error){if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});if(error instanceof Error&&'status'in error)return NextResponse.json({error:error.message},{status:Number(error.status)});if(typeof error==='object'&&error&&'code'in error&&error.code==='P2034')return NextResponse.json({error:'Paiement concurrent détecté. Recharge la fiche puis réessaie.'},{status:409});return NextResponse.json({error:'Impossible d’enregistrer le paiement.'},{status:500});}
}
