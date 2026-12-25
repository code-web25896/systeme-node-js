import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import Link from 'next/link';
import { CalendarDays, Download, FileBadge, GraduationCap, KeyRound, UserRoundPlus, Users } from 'lucide-react';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission } from '@/lib/authz';
import { db } from '@/lib/db';
import AdminShell from './admin-shell';
import DailyAttendance from './attendance/daily-attendance';
import CourseCatalogAdmin, { type AdminCourse } from './modules/course-catalog-admin';

export const dynamic = 'force-dynamic';

function tunisianDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
}

function mondayOfWeek(date: Date) {
  const monday = new Date(date);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday;
}

export default async function HomePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/connexion');
  const roles = session.user.roles || [];
  if (roles.includes('TRAINER') && !roles.some(role => ['SUPER_ADMIN', 'ADMIN', 'ACADEMIC_MANAGER'].includes(role))) redirect('/espace-formatrice');
  if (roles.includes('STUDENT') && !roles.some(role => ['SUPER_ADMIN', 'ADMIN', 'ENROLLMENT_MANAGER'].includes(role))) redirect('/espace-candidate');
  try { await requirePermission(session.user.id, 'dashboard:read'); }
  catch (error) { if (error instanceof AuthorizationError) redirect('/connexion'); throw error; }

  const today = tunisianDate();
  const day = new Date(`${today}T00:00:00.000Z`);
  const weekStart = mondayOfWeek(day);
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
  let stats = { candidates: 0, enrollments: 0, trainers: 0, sessions: 0 };
  let recentEnrollments: { id: string; firstName: string; lastName: string; course: string; enrolledAt: Date; hasPayment: boolean }[] = [];
  let unavailable = false;
  let courses: AdminCourse[] = [];
  let trainersForCourses: { id: string; firstName: string; lastName: string }[] = [];
  try {
    const [candidates, enrollments, trainers, sessions, documents, courseRows, trainerRows] = await Promise.all([
      db.candidate.count({ where: { status: { not: 'ARCHIVED' } } }),
      db.enrollment.count({ where: { status: { in: ['APPROVED', 'ACTIVE'] } } }),
      db.trainer.count({ where: { user: { is: { active: true } } } }),
      db.employmentSession.count({ where: { sessionDate: { gte: weekStart, lt: weekEnd }, status: { not: 'CANCELLED' } } }),
      db.enrollment.findMany({ take: 5, orderBy: { enrolledAt: 'desc' }, include: { candidate: { select: { firstName: true, lastName: true } }, course: { select: { title: true } }, payments: { where: { status: { in: ['PAID', 'PARTIAL'] } }, select: { id: true }, take: 1 } } }),
      db.course.findMany({ orderBy: [{ status: 'asc' }, { title: 'asc' }], include: { trainers: { select: { trainerId: true } }, _count: { select: { enrollments: true } } } }),
      db.trainer.findMany({ where: { user: { is: { active: true } } }, select: { id: true, user: { select: { firstName: true, lastName: true } } }, orderBy: { createdAt: 'asc' } }),
    ]);
    stats = { candidates, enrollments, trainers, sessions };
    recentEnrollments = documents.map(item => ({ id: item.id, firstName: item.candidate.firstName, lastName: item.candidate.lastName, course: item.course.title, enrolledAt: item.enrolledAt, hasPayment: item.payments.length > 0 }));
    courses = courseRows.map(item => ({ ...item, price: item.price.toString(), trainers: item.trainers }));
    trainersForCourses = trainerRows.map(item => ({ id: item.id, firstName: item.user?.firstName || 'Formatrice', lastName: item.user?.lastName || '' }));
  } catch {
    unavailable = true;
  }
  return <AdminShell active="Dashboard" adminName={session.user.name || 'Administration AIB'}>
    <div className="content admin-home">
      <div className="module-crumb"><strong>Dashboard</strong><span>/</span><span>Vue d’ensemble</span></div>
      <section className="admin-home-heading"><div><div className="eyebrow"><span className="live-dot"/> PILOTAGE DE L’ACADÉMIE</div><h1>Bonjour{session.user.name ? `, ${session.user.name.split(' ')[0]}` : ''}</h1><p>Les dossiers, les séances et les présences de l’académie, au même endroit.</p></div><div className="admin-home-date"><CalendarDays size={17}/>{new Intl.DateTimeFormat('fr-TN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Tunis' }).format(new Date())}</div></section>
      {unavailable && <div className="dashboard-db-error" role="status">Les indicateurs ne sont pas disponibles : vérifie la connexion à la base de données.</div>}
      <section className="admin-home-metrics" aria-label="Indicateurs de l’académie">
        <article><span className="admin-home-icon sand"><Users size={19}/></span><div><small>Candidates actives</small><strong>{stats.candidates}</strong></div></article>
        <article><span className="admin-home-icon sage"><GraduationCap size={19}/></span><div><small>Inscriptions confirmées</small><strong>{stats.enrollments}</strong></div></article>
        <article><span className="admin-home-icon blue"><UserRoundPlus size={19}/></span><div><small>Formatrices actives</small><strong>{stats.trainers}</strong></div></article>
        <article><span className="admin-home-icon rose"><CalendarDays size={19}/></span><div><small>Séances cette semaine</small><strong>{stats.sessions}</strong></div></article>
      </section>
      <section className="admin-documents panel"><header><div><div className="eyebrow"><span className="live-dot"/> DOCUMENTS ADMINISTRATIFS</div><h2>Attestations d’inscription</h2><p>Télécharge un document officiel à partir d’une inscription enregistrée.</p></div><Link href="/modules/inscriptions">Toutes les inscriptions</Link></header>{recentEnrollments.length ? <div className="admin-document-list">{recentEnrollments.map(item => <article key={item.id}><span className="admin-document-icon"><FileBadge size={18}/></span><div className="admin-document-person"><strong>{item.firstName} {item.lastName}</strong><span>{item.course} · inscrit(e) le {new Intl.DateTimeFormat('fr-TN',{dateStyle:'medium',timeZone:'UTC'}).format(item.enrolledAt)}</span></div><div className="admin-document-actions"><a href={`/api/enrollments/${item.id}/document?type=attestation`}><Download size={14}/> Attestation</a>{item.hasPayment && <a href={`/api/enrollments/${item.id}/document?type=receipt`}><Download size={14}/> Reçu</a>}</div></article>)}</div> : <p className="admin-document-empty">Aucune inscription enregistrée pour le moment.</p>}</section>
      <DailyAttendance initialDate={today}/>
      <CourseCatalogAdmin courses={courses} trainers={trainersForCourses}/>
      <section className="admin-account-hub panel"><div className="admin-account-hub-copy"><span><KeyRound size={17}/></span><div><div className="eyebrow">ACCÈS ET SÉCURITÉ</div><h2>Gestion des comptes</h2><p>Crée un accès, réinitialise un mot de passe ou désactive un compte depuis la fiche de la personne.</p></div></div><div className="admin-account-hub-links"><Link href="/candidates"><Users size={16}/> Comptes candidates <span>→</span></Link><Link href="/modules/formatrices"><GraduationCap size={16}/> Comptes formatrices <span>→</span></Link></div></section>
    </div>
  </AdminShell>;
}
