import {NextRequest,NextResponse} from 'next/server';
import {getServerSession} from 'next-auth';
import {authOptions} from '@/lib/auth-options';
import {AuthorizationError,requirePermission} from '@/lib/authz';
import {db} from '@/lib/db';
import {buildEnrollmentPdf,type EnrollmentDocumentType} from '@/lib/enrollment-pdf';

export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const session=await getServerSession(authOptions);
 try{
  await requirePermission(session?.user.id,'finance:read');const{id}=await params;const rawType=request.nextUrl.searchParams.get('type');const requestedPaymentId=request.nextUrl.searchParams.get('paymentId');
  if(!['attestation','receipt','invoice'].includes(rawType||''))return NextResponse.json({error:'Document inconnu.'},{status:400});const type=rawType as EnrollmentDocumentType;
  const enrollment=await db.enrollment.findUnique({where:{id},include:{candidate:true,course:true,payments:{where:{status:{in:['PAID','PARTIAL']}},orderBy:{paidAt:'desc'}},invoices:{orderBy:{issuedAt:'desc'}}}});
  if(!enrollment)return NextResponse.json({error:'Inscription introuvable.'},{status:404});
  const bytes=await buildEnrollmentPdf(enrollment,type,requestedPaymentId);const filename=`${type==='invoice'?'facture':type==='receipt'?'recu-paiement':'attestation-inscription'}-${enrollment.candidate.lastName.toLowerCase()}-${enrollment.candidate.firstName.toLowerCase()}.pdf`;
  return new NextResponse(new Uint8Array(bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'private, no-store'}});
 }catch(error){if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});if(error instanceof Error&&error.message==='Aucun paiement enregistré pour cette inscription.')return NextResponse.json({error:error.message},{status:404});return NextResponse.json({error:'Impossible de generer le document.'},{status:500});}
}
