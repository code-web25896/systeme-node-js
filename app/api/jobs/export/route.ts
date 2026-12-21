import {NextResponse} from 'next/server';
import {getServerSession} from 'next-auth';
import {authOptions} from '@/lib/auth-options';
import {AuthorizationError,requirePermission} from '@/lib/authz';
import {db} from '@/lib/db';
import {getOfferAvailability} from '@/lib/employment';
import {jsonStringArray} from '@/lib/json-string-array';
import {makeXlsx} from '@/lib/xlsx';

export async function GET(){
  const session=await getServerSession(authOptions);
  try{
    await requirePermission(session?.user.id,'jobs:read');
    const offers=await db.jobOffer.findMany({take:5000,orderBy:{createdAt:'desc'},include:{company:true,applications:{where:{status:'HIRED'},select:{id:true}},_count:{select:{applications:true}}}});
    const bytes=makeXlsx('Offres emploi',['Entreprise','Poste','Secteur','Lieu','Contrat','Salaire','Postes ouverts','Postes restants','Candidatures','Compétences','Échéance','Disponibilité','Créée le'],offers.map(offer=>{const state=getOfferAvailability({active:offer.active,deadline:offer.deadline,openings:offer.openings,hiredCount:offer.applications.length});const labels={OPEN:'Ouverte',FULL:'Pourvue',EXPIRED:'Échue',CLOSED:'Fermée'};return [offer.company.name,offer.title,offer.sector||'',offer.location||'',offer.contractType||'',offer.salary||'',String(offer.openings),String(state.availablePositions),String(offer._count.applications),jsonStringArray(offer.skills).join(', '),offer.deadline?.toISOString().slice(0,10)||'',labels[state.availability],offer.createdAt.toISOString()]}));
    const payload=new Uint8Array(bytes.byteLength);payload.set(bytes);
    return new NextResponse(payload.buffer,{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="emploi-aib.xlsx"','Cache-Control':'private, no-store'}});
  }catch(error){if(error instanceof AuthorizationError)return NextResponse.json({error:error.message},{status:error.status});return NextResponse.json({error:'Impossible de générer le fichier Excel Emploi.'},{status:500});}
}
