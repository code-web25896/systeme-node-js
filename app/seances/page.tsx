import {getServerSession} from 'next-auth';
import {redirect} from 'next/navigation';
import {authOptions} from '@/lib/auth-options';
import {AuthorizationError,requirePermission} from '@/lib/authz';
import AdminShell from '@/app/admin-shell';
import SchedulePage from './ui';
import './schedule.css';
export const dynamic='force-dynamic';
export default async function SessionsPage(){const session=await getServerSession(authOptions);if(!session?.user?.id)redirect('/connexion');try{await requirePermission(session.user.id,'schedules:read')}catch(error){if(error instanceof AuthorizationError)return <AdminShell active="Emploi du temps"><div className="content"><section className="panel"><h1>Accès refusé</h1></section></div></AdminShell>;throw error;}return <AdminShell active="Emploi du temps" adminName={session.user.name||'Hanen AIB'}><SchedulePage/></AdminShell>}
