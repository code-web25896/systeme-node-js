import {redirect} from 'next/navigation';
import {getServerSession} from 'next-auth';
import {authOptions} from '@/lib/auth-options';
export const dynamic='force-dynamic';
export default async function HomePage(){const session=await getServerSession(authOptions);if(!session?.user?.id)redirect('/connexion');const roles=session.user.roles||[];if(roles.includes('TRAINER')&&!roles.some(role=>['SUPER_ADMIN','ADMIN','ACADEMIC_MANAGER'].includes(role)))redirect('/espace-formatrice');if(roles.includes('STUDENT')&&!roles.some(role=>['SUPER_ADMIN','ADMIN','ENROLLMENT_MANAGER'].includes(role)))redirect('/espace-candidate');redirect('/modules/inscriptions');}
