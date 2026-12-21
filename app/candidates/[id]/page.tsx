import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import CandidateDetail from './ui';
import AdminShell from '@/app/admin-shell';

export const dynamic='force-dynamic';

export default async function CandidateDetailPage({params}:{params:Promise<{id:string}>}) {
  const session=await getServerSession(authOptions);
  if(!session?.user?.id)redirect('/connexion');
  try{await requirePermission(session.user.id,'candidates:read')}catch(error){if(error instanceof AuthorizationError)return <AdminShell active="Candidates"><div className="content"><section className="panel"><h1>Accès refusé</h1><Link href="/candidates" className="text-link">Retour aux candidates</Link></section></div></AdminShell>;throw error;}
  const {id}=await params;
  return <AdminShell active="Candidates" adminName={session.user.name||'Hanen AIB'}><CandidateDetail id={id}/></AdminShell>;
}
