import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth-options';
import { requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';
import Link from 'next/link';
import CandidatesClient from './ui';
import AdminShell from '@/app/admin-shell';
import {calculatePaymentBalance} from '@/lib/payment-balance';

export const dynamic = 'force-dynamic';

export default async function CandidatesPage({searchParams}:{searchParams:Promise<{q?:string}>}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/connexion');
  try {
    await requirePermission(session.user.id, 'candidates:read');
  } catch {
    return <AdminShell active="Candidates"><div className="content"><section className="panel"><h1>Accès refusé</h1><p>Votre rôle ne permet pas de consulter les candidatures.</p><Link className="text-link" href="/">Retour au dashboard</Link></section></div></AdminShell>;
  }
  let serializable: { id: string; firstName: string; lastName: string; email: string | null; phone: string | null; address:string|null; city: string | null; country: string | null; status: string; createdAt: string; course: string; total:string;paid:string;remaining:string; payment:string }[] = [];
  let courses: { id: string; title: string }[] = [];
  let total = 0;
  let databaseUnavailable = false;
  const query=(await searchParams).q?.trim().slice(0,120) || '';
  let canManageCandidates = false;
  try { await requirePermission(session.user.id, 'candidates:write'); canManageCandidates = true; } catch { canManageCandidates = false; }
  const where=query?{OR:[{firstName:{contains:query}},{lastName:{contains:query}},{email:{contains:query}}]}:{};
  try {
    const [items, publishedCourses, candidateCount] = await Promise.all([
      db.candidate.findMany({ where, take: 10, orderBy: { createdAt: 'desc' }, include: { enrollments: { where: { status: { in: ['APPROVED', 'ACTIVE'] } }, include: { course: { select: { title: true } }, payments: { where: { status: { in: ['PAID','PARTIAL'] } } } } } } }),
      db.course.findMany({ where: { status: 'PUBLISHED' }, select: { id: true, title: true }, orderBy: { title: 'asc' } }),
      db.candidate.count({where}),
    ]);
    serializable = items.map((item) => ({
      id: item.id, firstName: item.firstName, lastName: item.lastName, email: item.email,
      phone: item.phone, address:item.address, city: item.city, country: item.country, status: item.status,
      createdAt:item.enrollments[0]?.enrolledAt.toISOString()||item.createdAt.toISOString(),course:item.enrollments[0]?.course.title||'—',total:item.enrollments[0]?`${calculatePaymentBalance(item.enrollments[0].priceAtEnrollment,item.enrollments[0].payments).total.toFixed(3)} ${item.enrollments[0].currency}`:'—',paid:item.enrollments[0]?`${calculatePaymentBalance(item.enrollments[0].priceAtEnrollment,item.enrollments[0].payments).paid.toFixed(3)} ${item.enrollments[0].currency}`:'—',remaining:item.enrollments[0]?`${calculatePaymentBalance(item.enrollments[0].priceAtEnrollment,item.enrollments[0].payments).remaining.toFixed(3)} ${item.enrollments[0].currency}`:'—',payment:item.enrollments.length?(({'UNPAID':'Non payé','ADVANCE':'Avance payée','PARTIAL':'Partiellement payé','PAID':'Payé intégralement'} as Record<string,string>)[calculatePaymentBalance(item.enrollments[0].priceAtEnrollment,item.enrollments[0].payments).status]||'—'):'—',
    }));
    courses = publishedCourses;
    total = candidateCount;
  } catch (error) {
    databaseUnavailable = true;
    console.warn('Candidates: données non chargées car MySQL/MariaDB ne répond pas.');
  }
  return <AdminShell active="Candidates" adminName={session.user.name || 'Hanen AIB'}><CandidatesClient initialItems={serializable} initialTotal={total} courses={courses} databaseUnavailable={databaseUnavailable} initialSearch={query} canManage={canManageCandidates}/></AdminShell>;
}
