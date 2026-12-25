import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { ArrowUpRight, CalendarDays, CircleDollarSign, FileText, GraduationCap, Users } from 'lucide-react';
import { authOptions } from '@/lib/auth-options';
import { AuthorizationError, requirePermission, type PermissionKey } from '@/lib/authz';
import { db } from '@/lib/db';
import AdminShell from '@/app/admin-shell';
import EnrollmentCreate from '../enrollment-create';
import TrainerWorkspace,{type TrainerItem} from '../trainer-workspace';
import CourseCreate from '../course-create';
import { jsonStringArray } from '@/lib/json-string-array';
import {calculatePaymentBalance} from '@/lib/payment-balance';

const modules = {
  inscriptions: { title: 'Inscriptions', description: 'Gérez les inscriptions approuvées, leurs formations, leur tarif et leur planning.', permission: 'candidates:read', icon: Users, kind: 'enrollments' },
  apprenantes: { title: 'Apprenantes', description: 'Consultez les parcours, formations et statuts de vos apprenantes.', permission: 'students:read', icon: GraduationCap, kind: 'students' },
  formatrices: { title: 'Formatrices', description: 'Gérez les profils, spécialités et affectations pédagogiques.', permission: 'trainers:read', icon: Users, kind: 'trainers' },
  formations: { title: 'Formations', description: 'Administrez le catalogue et les parcours proposés par l’académie.', permission: 'courses:read', icon: GraduationCap, kind: 'courses' },
  evenements: { title: 'Masterclass & événements', description: 'Pilotez vos masterclass, sessions et rendez-vous internationaux.', permission: 'events:read', icon: CalendarDays, kind: 'events' },
  emploi: { title: 'Emploi & recrutement', description: 'Suivez les offres partenaires et l’insertion professionnelle des diplômées.', permission: 'jobs:read', icon: Users, kind: 'jobs' },
  finance: { title: 'Finance', description: 'Consultez les encaissements, les paiements en attente et les dépenses.', permission: 'finance:read', icon: CircleDollarSign, kind: 'payments' },
  facturation: { title: 'Facturation', description: 'Retrouvez les factures émises et leur rattachement aux inscriptions.', permission: 'finance:read', icon: FileText, kind: 'invoices' },
  certifications: { title: 'Certifications', description: 'Consultez les certificats délivrés aux apprenantes.', permission: 'certificates:read', icon: FileText, kind: 'certificates' },
  crm: { title: 'CRM & prospects', description: 'Centralisez les prospects et l’historique de leurs interactions.', permission: 'crm:read', icon: Users, kind: 'crm' },
  communication: { title: 'Communication', description: 'Consultez les notifications internes de votre espace.', permission: 'dashboard:read', icon: FileText, kind: 'notifications' },
  documents: { title: 'Documents', description: 'Accédez aux fichiers associés aux dossiers et aux parcours.', permission: 'documents:read', icon: FileText, kind: 'documents' },
  rapports: { title: 'Rapports & analytics', description: 'Suivez les indicateurs calculés à partir des données enregistrées.', permission: 'reports:read', icon: CircleDollarSign, kind: 'reports' },
  parametres: { title: 'Paramètres', description: 'Consultez les utilisateurs, rôles et permissions de l’espace.', permission: 'users:manage', icon: FileText, kind: 'settings' },
} satisfies Record<string, { title: string; description: string; permission: PermissionKey; icon: typeof Users; kind: string }>;

type ModuleRow = { [key: string]: string | Date };

type RevenuePeriod = { amount: number; payments: number };

function tunisianDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const value = (type: string) => parts.find(part => part.type === type)?.value || '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

function shiftDateKey(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function tunisianMidnight(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const utcGuess = Date.UTC(year, month - 1, day);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(utcGuess));
  const value = (type: string) => Number(parts.find(part => part.type === type)?.value || 0);
  const localAsUtc = Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'), value('second'));
  return new Date(utcGuess - (localAsUtc - utcGuess));
}

function dateKeyMonthStart(dateKey: string) {
  return `${dateKey.slice(0, 7)}-01`;
}

async function getRevenuePeriod(startKey: string, endKey: string): Promise<RevenuePeriod> {
  const result = await db.payment.aggregate({
    where: {
      status: { in: ['PAID', 'PARTIAL'] },
      currency: 'TND',
      paidAt: { gte: tunisianMidnight(startKey), lt: tunisianMidnight(endKey) },
    },
    _sum: { amount: true },
    _count: { _all: true },
  });
  return { amount: Number(result._sum.amount || 0), payments: result._count._all };
}

async function getRows(kind: string) {
  switch (kind) {
    case 'enrollments': return (await db.enrollment.findMany({ take: 100, orderBy: { enrolledAt: 'desc' }, include: { candidate: true, course: true, assignments: { where: { status: { in: ['CONFIRMED', 'ATTENDED', 'ABSENT'] } } }, payments: { where: { status: { in: ['PAID', 'PARTIAL'] } } } } })).map(x => { const balance=calculatePaymentBalance(x.priceAtEnrollment,x.payments); const paid=balance.paid; const total=balance.total; return { id:x.id,name:`INS-${x.id.slice(-7).toUpperCase()}`,candidate:`${x.candidate.firstName} ${x.candidate.lastName}`,email:x.candidate.email,course:x.course.title,amount:`${total.toFixed(3)} ${x.currency}`,paid:`${paid.toFixed(3)} ${x.currency}`,paymentStatus:paid<=0?'NON PAYÉ':paid>=total?'PAYÉ INTÉGRALEMENT':x.payments.length===1?'AVANCE PAYÉE':'PARTIELLEMENT PAYÉ',documents:'Télécharger',sessions:`${x.assignments.length}`,status:x.status,date:x.enrolledAt }; });
    case 'students': return (await db.student.findMany({ take: 50, orderBy: { createdAt: 'desc' }, include: { user: true, enrollments: { include: { course: true } } } })).map(x => ({ number: x.studentNumber, name: x.user ? `${x.user.firstName} ${x.user.lastName}` : 'Profil à compléter', email: x.user?.email || '—', courses: x.enrollments.map(e => e.course.title).join(', ') || 'Aucune formation', enrollments: `${x.enrollments.length}`, status: x.enrollments.some(e => e.status === 'ACTIVE') ? 'ACTIVE' : 'À SUIVRE', date: x.createdAt }));
    case 'trainers': return (await db.trainer.findMany({take:100,include:{user:true,courses:{include:{course:true}},_count:{select:{employmentSessions:true}}},orderBy:{createdAt:'desc'}})).map(x=>({id:x.id,firstName:x.user?.firstName||'',lastName:x.user?.lastName||'',name:x.user?`${x.user.firstName} ${x.user.lastName}`:'Profil à compléter',email:x.user?.email||'',phone:x.user?.phone||'',country:x.country||'',specialties:jsonStringArray(x.specialties).join('|'),languages:jsonStringArray(x.languages).join('|'),courseIds:x.courses.map(item=>item.courseId).join('|'),courseNames:x.courses.map(item=>item.course.title).join('|'),courses:`${x.courses.length}`,sessions:`${x._count.employmentSessions}`,active:x.user?.active?'true':'false',status:x.user?.active?'ACTIVE':'DÉSACTIVÉ',date:x.createdAt}));
    case 'courses': return (await db.course.findMany({ take: 50, orderBy: { updatedAt: 'desc' }, include: { _count: { select: { enrollments: true, modules: true, trainers: true } } } })).map(x => ({ name: x.title, category: x.category, level: x.level || 'Tous niveaux', duration: x.durationHours ? `${x.durationHours} h` : 'À définir', price: `${x.price.toString()} ${x.currency}`, learners: `${x._count.enrollments}`, modules: `${x._count.modules}`, trainers: `${x._count.trainers}`, status: x.status, date: x.updatedAt }));
    case 'events': return (await db.event.findMany({ take: 50, orderBy: { startsAt: 'asc' }, include: { _count: { select: { participants: true, trainers: true } } } })).map(x => ({ name: x.title, date: x.startsAt, time: `${new Intl.DateTimeFormat('fr-TN',{hour:'2-digit',minute:'2-digit',timeZone:'UTC'}).format(x.startsAt)} – ${new Intl.DateTimeFormat('fr-TN',{hour:'2-digit',minute:'2-digit',timeZone:'UTC'}).format(x.endsAt)}`, location: [x.venue, x.city, x.country].filter(Boolean).join(' · ') || 'Lieu à préciser', participants: `${x._count.participants}${x.capacity ? ` / ${x.capacity}` : ''}`, trainers: `${x._count.trainers}`, status: x.status }));
    case 'jobs': return (await db.jobOffer.findMany({ take: 50, orderBy: { createdAt: 'desc' }, include: { company: true, _count: { select: { applications: true } } } })).map(x => ({ name: x.title, company: x.company.name, sector: x.sector || '—', location: x.location || '—', contract: x.contractType || '—', applications: `${x._count.applications}`, status: x.active ? 'OUVERTE' : 'FERMÉE', date: x.deadline || x.createdAt }));
    case 'payments': return (await db.payment.findMany({ take: 50, orderBy: { createdAt: 'desc' }, include: { enrollment: { include: { candidate: true, course: true } }, event: true } })).map(x => ({ reference: x.reference || `PAY-${x.id.slice(-7).toUpperCase()}`, payer: x.enrollment ? `${x.enrollment.candidate.firstName} ${x.enrollment.candidate.lastName}` : x.event?.title || '—', purpose: x.enrollment?.course.title || x.event?.title || '—', amount: `${x.amount.toString()} ${x.currency}`, method: x.method, status: x.status, date: x.paidAt || x.createdAt }));
    case 'invoices': return (await db.invoice.findMany({take:100,orderBy:{issuedAt:'desc'},include:{enrollment:{include:{candidate:true,course:true,payments:{where:{status:{in:['PAID','PARTIAL']}}}}},event:true}})).map(x=>{const balance=x.enrollment?calculatePaymentBalance(x.enrollment.priceAtEnrollment,x.enrollment.payments):null;return{id:x.id,enrollmentId:x.enrollmentId||'',number:x.number,customer:x.enrollment?`${x.enrollment.candidate.firstName} ${x.enrollment.candidate.lastName}`:x.event?.title||'—',purpose:x.enrollment?.course.title||x.event?.title||'—',amount:`${x.amount.toString()} ${x.currency}`,paid:balance?`${balance.paid.toFixed(3)} ${x.currency}`:'—',remaining:balance?`${balance.remaining.toFixed(3)} ${x.currency}`:'—',due:x.dueAt?new Intl.DateTimeFormat('fr-TN',{dateStyle:'medium'}).format(x.dueAt):'Sans échéance',status:balance?.status==='PAID'?'PAYÉE':x.dueAt&&x.dueAt<new Date()?'EN RETARD':balance?.status==='PARTIAL'||balance?.status==='ADVANCE'?'AVANCE / PARTIEL':'À PAYER',date:x.issuedAt};});
    case 'certificates': return (await db.certificate.findMany({ take: 50, orderBy: { issuedAt: 'desc' }, include: { student: { include: { user: true } } } })).map(x => ({ number: x.number, learner: x.student.user ? `${x.student.user.firstName} ${x.student.user.lastName}` : x.student.studentNumber, course: x.courseTitle, status: x.revokedAt ? 'RÉVOQUÉ' : 'VALIDE', date: x.issuedAt }));
    case 'crm': return (await db.candidate.findMany({ take: 100, orderBy: { updatedAt: 'desc' }, include: { activities: { orderBy: { occurredAt: 'desc' }, take: 1 } } })).map(x => ({ candidate: `${x.firstName} ${x.lastName}`, email: x.email, stage: x.status, interaction: x.activities[0]?.kind || 'Aucune interaction', summary: x.activities[0]?.summary || (x.source ? `Source : ${x.source}` : 'Prospect à contacter.'), date: x.activities[0]?.occurredAt || x.updatedAt }));
    case 'notifications': return (await db.notification.findMany({ take: 50, orderBy: { createdAt: 'desc' }, include: { user: { select: { firstName: true, lastName: true, email: true } } } })).map(x => ({ title: x.title, recipient: `${x.user.firstName} ${x.user.lastName}`, email: x.user.email, message: x.body, status: x.readAt ? 'LUE' : 'NON LUE', date: x.createdAt }));
    case 'documents': return (await db.document.findMany({ take: 50, orderBy: { uploadedAt: 'desc' }, include: { candidate: true, student: { include: { user: true } }, trainer: { include: { user: true } } } })).map(x => ({ name: x.fileName, type: x.kind, owner: x.candidate ? `${x.candidate.firstName} ${x.candidate.lastName}` : x.student?.user ? `${x.student.user.firstName} ${x.student.user.lastName}` : x.trainer?.user ? `${x.trainer.user.firstName} ${x.trainer.user.lastName}` : 'Académie', size: `${Math.ceil(x.sizeBytes / 1024)} Ko`, mime: x.mimeType, status: 'ARCHIVÉ', date: x.uploadedAt }));
    case 'reports': {
      const [candidates, students, courses, payments, hires, activeJobs] = await Promise.all([db.candidate.count(), db.student.count(), db.course.count(), db.payment.aggregate({ where: { status: 'PAID' }, _sum: { amount: true } }), db.jobApplication.count({ where: { status: 'HIRED' } }), db.jobApplication.count()]);
      return [{ name: 'Candidates', details: `${candidates} dossiers`, status: 'TOTAL', date: new Date() }, { name: 'Apprenantes', details: `${students} profils`, status: 'TOTAL', date: new Date() }, { name: 'Formations', details: `${courses} au catalogue`, status: 'TOTAL', date: new Date() }, { name: 'Paiements encaissés', details: `${payments._sum.amount?.toString() || '0'} TND`, status: 'AGRÉGAT', date: new Date() }, { name: 'Insertion', details: `${hires} recrutées sur ${activeJobs} candidatures`, status: 'AGRÉGAT', date: new Date() }];
    }
    case 'settings': return (await db.user.findMany({ take: 50, orderBy: { createdAt: 'desc' }, include: { roles: { include: { role: true } } } })).map(x => ({ name: `${x.firstName} ${x.lastName}`, email: x.email, phone: x.phone || '—', roles: x.roles.map(r => r.role.name).join(', ') || 'Sans rôle', status: x.active ? 'ACTIF' : 'DÉSACTIVÉ', date: x.createdAt }));
    default: return [];
  }
}

const columns: Record<string, { key: string; label: string }[]> = {
  inscriptions: [{key:'name',label:'Référence'}, {key:'candidate',label:'Candidate'}, {key:'email',label:'E-mail'}, {key:'course',label:'Formation'}, {key:'amount',label:'Tarif'}, {key:'paid',label:'Versé'}, {key:'paymentStatus',label:'Paiement'}, {key:'documents',label:'Documents'}, {key:'sessions',label:'Séances'}, {key:'status',label:'Statut'}, {key:'date',label:'Date'}],
  apprenantes: [{key:'number',label:'N° apprenante'}, {key:'name',label:'Nom'}, {key:'email',label:'E-mail'}, {key:'courses',label:'Parcours'}, {key:'enrollments',label:'Inscriptions'}, {key:'status',label:'Statut'}, {key:'date',label:'Depuis'}],
  formatrices: [{key:'name',label:'Formatrice'}, {key:'specialties',label:'Spécialités'}, {key:'location',label:'Pays'}, {key:'courses',label:'Formations'}, {key:'sessions',label:'Séances'}, {key:'status',label:'Statut'}],
  formations: [{key:'name',label:'Formation'}, {key:'category',label:'Catégorie'}, {key:'level',label:'Niveau'}, {key:'duration',label:'Durée'}, {key:'price',label:'Tarif'}, {key:'learners',label:'Inscrites'}, {key:'modules',label:'Modules'}, {key:'status',label:'Publication'}],
  evenements: [{key:'name',label:'Événement'}, {key:'date',label:'Date'}, {key:'time',label:'Horaire'}, {key:'location',label:'Lieu'}, {key:'participants',label:'Participants'}, {key:'trainers',label:'Intervenantes'}, {key:'status',label:'Statut'}],
  emploi: [{key:'name',label:'Poste'}, {key:'company',label:'Entreprise'}, {key:'sector',label:'Secteur'}, {key:'location',label:'Lieu'}, {key:'contract',label:'Contrat'}, {key:'applications',label:'Candidatures'}, {key:'status',label:'Publication'}, {key:'date',label:'Échéance'}],
  finance: [{key:'reference',label:'Référence'}, {key:'payer',label:'Payeur'}, {key:'purpose',label:'Objet'}, {key:'amount',label:'Montant'}, {key:'method',label:'Mode'}, {key:'status',label:'Statut'}, {key:'date',label:'Date'}],
  facturation: [{key:'number',label:'N° facture'}, {key:'customer',label:'Élève'}, {key:'purpose',label:'Formation'}, {key:'amount',label:'Prix total'}, {key:'paid',label:'Payé'}, {key:'remaining',label:'Reste'}, {key:'due',label:'Échéance'}, {key:'status',label:'État'}, {key:'documents',label:'PDF'}, {key:'date',label:'Émise le'}],
  certifications: [{key:'number',label:'N° certificat'}, {key:'learner',label:'Apprenante'}, {key:'course',label:'Formation validée'}, {key:'status',label:'Validité'}, {key:'date',label:'Délivré le'}],
  crm: [{key:'candidate',label:'Prospect'}, {key:'email',label:'E-mail'}, {key:'stage',label:'Étape pipeline'}, {key:'interaction',label:'Type de contact'}, {key:'summary',label:'Compte rendu'}, {key:'date',label:'Interaction le'}],
  communication: [{key:'title',label:'Notification'}, {key:'recipient',label:'Destinataire'}, {key:'message',label:'Message'}, {key:'status',label:'Lecture'}, {key:'date',label:'Envoyée le'}],
  documents: [{key:'name',label:'Fichier'}, {key:'type',label:'Type'}, {key:'owner',label:'Dossier rattaché'}, {key:'size',label:'Taille'}, {key:'mime',label:'Format'}, {key:'date',label:'Ajouté le'}],
  parametres: [{key:'name',label:'Utilisateur'}, {key:'email',label:'E-mail de connexion'}, {key:'phone',label:'Téléphone'}, {key:'roles',label:'Rôles et accès'}, {key:'status',label:'Compte'}, {key:'date',label:'Créé le'}],
  rapports: [{key:'name',label:'Indicateur'}, {key:'details',label:'Résultat'}, {key:'status',label:'Type'}, {key:'date',label:'Calculé le'}],
};

function ModuleRecords({ slug, rows, title, Icon }: { slug: string; rows: ModuleRow[]; title: string; Icon: typeof Users }) {
  const format = (value: string | Date | undefined) => value instanceof Date ? new Intl.DateTimeFormat('fr-TN', { dateStyle: 'medium', timeZone: 'UTC' }).format(value) : value || '—';
  const statusLabel = (value: string | Date | undefined) => ({APPROVED:'Approuvée',RESERVED:'Réservée',ACTIVE:'Active',PENDING:'En attente',COMPLETED:'Terminée',REJECTED:'Refusée',CANCELLED:'Annulée',WITHDRAWN:'Retirée',PUBLISHED:'Publiée',DRAFT:'Brouillon',ARCHIVED:'Archivée',OUVERTE:'Ouverte',FERMÉE:'Fermée',VALIDE:'Valide',RÉVOQUÉ:'Révoqué',LUE:'Lue','NON LUE':'Non lue','EN RETARD':'En retard',ÉMISE:'Émise',ACTIF:'Actif',DÉSACTIVÉ:'Désactivé'} as Record<string,string>)[String(value)] || format(value);
  if (!rows.length) return <section className="panel module-empty"><div className="module-empty-icon"><Icon size={22}/></div><strong>Aucun élément dans {title.toLowerCase()}</strong><p>Les informations de cette rubrique apparaîtront ici dès leur création.</p>{slug === 'formatrices' && <Link className="button primary" href="/seances">Ouvrir le planning</Link>}</section>;
  if (slug === 'formations') return <section className="module-course-grid">{rows.map((row,index)=><article className="panel module-course-card" key={`${String(row.name)}-${index}`}><div className="module-course-top"><span>{format(row.category)}</span><span className={`status ${row.status==='PUBLISHED'?'complete':''}`}>{statusLabel(row.status)}</span></div><h2>{format(row.name)}</h2><p>{format(row.level)} · {format(row.duration)}</p><div className="module-course-price">{format(row.price)}</div><div className="module-course-facts"><span>{format(row.learners)} inscrites</span><span>{format(row.modules)} modules</span><span>{format(row.trainers)} formatrices</span></div></article>)}</section>;
  if (slug === 'communication') return <section className="module-message-list">{rows.map((row,index)=><article className="panel module-message" key={`${String(row.title)}-${index}`}><div className="module-message-icon"><ArrowUpRight size={17}/></div><div className="module-message-body"><div><strong>{format(row.title)}</strong><span className={`status ${row.status==='LUE'?'complete':''}`}>{statusLabel(row.status)}</span></div><p>{format(row.message)}</p><small>À {format(row.recipient)} · {format(row.date)}</small></div></article>)}</section>;
  if (slug === 'rapports') return <section className="module-report-grid">{rows.map((row,index)=><article className="panel module-report-card" key={`${String(row.name)}-${index}`}><span>{format(row.name)}</span><strong>{format(row.details)}</strong><small>{statusLabel(row.status)} · {format(row.date)}</small></article>)}</section>;
  if (slug === 'crm') {const stages=[['NEW','Nouvelles'],['CONTACTED','Contactées'],['APPLICATION_IN_PROGRESS','Dossier en cours'],['APPLICATION_COMPLETE','Dossier complet'],['ACCEPTED','Acceptées'],['ENROLLED','Inscrites'],['REJECTED','Refusées'],['ARCHIVED','Archivées']];return <section className="crm-board">{stages.map(([key,label])=>{const stageRows=rows.filter(row=>row.stage===key);return <div className="crm-column" key={key}><div className="crm-column-head"><strong>{label}</strong><span>{stageRows.length}</span></div>{stageRows.length?stageRows.map((row,index)=><article className="panel crm-card" key={`${String(row.candidate)}-${index}`}><strong>{format(row.candidate)}</strong><span>{format(row.email)}</span><p>{format(row.summary)}</p><small>{format(row.interaction)} · {format(row.date)}</small></article>):<div className="crm-column-empty">Aucun prospect</div>}</div>})}</section>}
  if (slug === 'emploi') return <section className="job-board">{rows.map((row,index)=><article className="panel job-card" key={`${String(row.name)}-${index}`}><div className="job-company-mark">{String(row.company||'A').slice(0,1).toUpperCase()}</div><div className="job-card-main"><div className="job-card-title"><div><h2>{format(row.name)}</h2><span>{format(row.company)} · {format(row.sector)}</span></div><span className={`status ${row.status==='OUVERTE'?'complete':''}`}>{statusLabel(row.status)}</span></div><div className="job-card-meta"><span>{format(row.location)}</span><span>{format(row.contract)}</span><strong>{format(row.applications)} candidatures</strong><span>Échéance · {format(row.date)}</span></div></div></article>)}</section>;
  if (slug === 'documents') return <section className="document-grid">{rows.map((row,index)=><article className="panel document-card" key={`${String(row.name)}-${index}`}><div className="document-file-icon"><FileText size={20}/></div><div className="document-card-title"><strong>{format(row.name)}</strong><span>{format(row.type)} · {format(row.size)}</span></div><div className="document-owner">{format(row.owner)}</div><div className="document-card-foot"><span>{format(row.mime)}</span><span>{format(row.date)}</span></div></article>)}</section>;
  if (slug === 'evenements') return <section className="module-event-list">{rows.map((row,index)=>{const date=row.date instanceof Date?row.date:new Date(String(row.date));return <article className="panel module-event-card" key={`${String(row.name)}-${index}`}><div className="module-event-date"><strong>{new Intl.DateTimeFormat('fr-TN',{day:'2-digit',timeZone:'UTC'}).format(date)}</strong><span>{new Intl.DateTimeFormat('fr-TN',{month:'short',timeZone:'UTC'}).format(date)}</span></div><div className="module-event-body"><div><h2>{format(row.name)}</h2><span className="status">{statusLabel(row.status)}</span></div><p>{format(row.location)} · {format(row.time)}</p><small>{format(row.participants)} participantes · {format(row.trainers)} formatrices</small></div></article>})}</section>;
  const tableColumns = columns[slug] || columns.rapports;
  return <section className="panel module-table-panel"><div className="panel-head"><div><h2>{title} · registre</h2><p>{slug === 'inscriptions' ? 'Chaque ligne montre l’inscription, son versement et les justificatifs à télécharger.' : `Données propres au module ${title.toLowerCase()}.`}</p></div></div><div className="candidate-table-scroll"><table className="candidate-table"><thead><tr>{tableColumns.map(column=><th key={column.key}>{column.label}</th>)}</tr></thead><tbody>{rows.map((row,index)=><tr key={`${String(row.name || row.number || row.reference || row.candidate || row.title)}-${index}`}>{tableColumns.map(column=><td key={column.key}>{column.key==='documents'&&slug==='inscriptions'?<span className="enrollment-doc-links"><a href={`/api/enrollments/${String(row.id)}/document?type=attestation`}>Attestation</a><a href={`/api/enrollments/${String(row.id)}/document?type=invoice`}>Facture</a>{String(row.paymentStatus)!=='NON PAYÉ'&&<a href={`/api/enrollments/${String(row.id)}/document?type=receipt`}>Reçu</a>}</span>:column.key==='documents'&&slug==='facturation'&&row.enrollmentId?<a className="enrollment-doc-links" href={`/api/enrollments/${String(row.enrollmentId)}/document?type=invoice`}>Télécharger PDF</a>:column.key==='status'||column.key==='paymentStatus'?<span className={`status ${['ACTIVE','VALIDE','PAID','PUBLISHED','LUE','COMPLETED','PAYÉE'].includes(String(row[column.key]))?'complete':''}`}>{statusLabel(row[column.key])}</span>:format(row[column.key])}</td>)}</tr>)}</tbody></table></div></section>;
}

function RevenueSummary({ periods }: { periods: { today: RevenuePeriod; week: RevenuePeriod; month: RevenuePeriod } }) {
  const cards = [
    { label: 'Aujourd’hui', hint: 'Encaissements du jour', value: periods.today },
    { label: 'Cette semaine', hint: 'Depuis lundi', value: periods.week },
    { label: 'Ce mois', hint: 'Depuis le 1er du mois', value: periods.month },
  ];
  const formatAmount = (amount: number) => `${amount.toLocaleString('fr-TN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND`;
  return <section className="revenue-summary" aria-label="Encaissements du centre">
    <div className="revenue-summary-heading"><div><span className="eyebrow"><span className="live-dot"/> SUIVI DES ENCAISSEMENTS</span><h2>Entrées du centre</h2><p>Sommes des paiements reçus, calculées depuis les opérations enregistrées.</p></div><div className="revenue-summary-unit">TND <span>· paiements confirmés</span></div></div>
    <div className="revenue-summary-grid">{cards.map(card => <article className="revenue-period-card" key={card.label}><div className="revenue-period-top"><span>{card.label}</span><CalendarDays size={17}/></div><strong>{formatAmount(card.value.amount)}</strong><div className="revenue-period-bottom"><span>{card.hint}</span><span>{card.value.payments} paiement{card.value.payments === 1 ? '' : 's'}</span></div></article>)}</div>
  </section>;
}

export default async function ModulePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if(!['inscriptions','formatrices','facturation'].includes(slug))redirect('/modules/inscriptions');
  const moduleConfig = modules[slug as keyof typeof modules];
  if (!moduleConfig) notFound();
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/connexion');
  try { await requirePermission(session.user.id, moduleConfig.permission); }
  catch (error) { if (error instanceof AuthorizationError) return <main className="main"><div className="content"><section className="panel"><h1>Accès refusé</h1><p>Votre rôle ne permet pas d’ouvrir ce module.</p><Link href="/" className="text-link">Retour au dashboard</Link></section></div></main>; throw error; }
  let rows: ModuleRow[] = [];
  let databaseUnavailable = false;
  let enrollmentCandidates: {id:string;label:string}[] = [];
  let enrollmentCourses: {id:string;label:string}[] = [];
  let trainerCourses: {id:string;label:string}[] = [];
  let activeTrainerOptions:{id:string;label:string}[]=[];
  let canCreateCourse=false;
  let revenuePeriods: { today: RevenuePeriod; week: RevenuePeriod; month: RevenuePeriod } = {
    today: { amount: 0, payments: 0 }, week: { amount: 0, payments: 0 }, month: { amount: 0, payments: 0 },
  };
  try {
    rows = await getRows(moduleConfig.kind) as unknown as ModuleRow[];
    if (slug === 'facturation') {
      const today = tunisianDateKey(new Date());
      const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
      const weekStart = shiftDateKey(today, -((weekday + 6) % 7));
      const monthStart = dateKeyMonthStart(today);
      const monthStartDate = new Date(`${monthStart}T12:00:00Z`);
      const nextMonth = new Date(Date.UTC(monthStartDate.getUTCFullYear(), monthStartDate.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
      const [day, week, month] = await Promise.all([
        getRevenuePeriod(today, shiftDateKey(today, 1)),
        getRevenuePeriod(weekStart, shiftDateKey(weekStart, 7)),
        getRevenuePeriod(monthStart, nextMonth),
      ]);
      revenuePeriods = { today: day, week, month };
    }
    if (slug === 'formatrices') {const courses=await db.course.findMany({where:{status:'PUBLISHED'},select:{id:true,title:true},orderBy:{title:'asc'},take:300});trainerCourses=courses.map(course=>({id:course.id,label:course.title}));}
    if (slug === 'inscriptions') {
      const [candidates, courses, trainers] = await Promise.all([
        db.candidate.findMany({where:{status:{not:'ARCHIVED'}},select:{id:true,firstName:true,lastName:true,email:true},orderBy:[{lastName:'asc'},{firstName:'asc'}],take:500}),
        db.course.findMany({where:{status:'PUBLISHED'},select:{id:true,title:true},orderBy:{title:'asc'},take:300}),
        db.trainer.findMany({where:{user:{is:{active:true}}},include:{user:{select:{firstName:true,lastName:true}}},orderBy:{createdAt:'desc'},take:300}),
      ]);
      activeTrainerOptions=trainers.filter(trainer=>trainer.user).map(trainer=>({id:trainer.id,label:`${trainer.user!.firstName} ${trainer.user!.lastName}`}));
      try{await requirePermission(session.user.id,'courses:write');canCreateCourse=true}catch{canCreateCourse=false;}
      enrollmentCandidates=candidates.map(candidate=>({id:candidate.id,label:`${candidate.firstName} ${candidate.lastName}${candidate.email?` · ${candidate.email}`:''}`}));
      enrollmentCourses=courses.map(course=>({id:course.id,label:course.title}));
    }
  } catch (error) {
    // A local demo can still render its shell when MySQL/MariaDB has not been started.
    // Do not expose Prisma's development error overlay to the user.
    databaseUnavailable = true;
    const prismaCode = typeof error === 'object' && error && 'code' in error ? String(error.code) : 'unknown';
    const safeMessage = error instanceof Error ? error.message : String(error);
    console.error(`[database] Module ${slug} failed (${prismaCode}): ${safeMessage}`);
    rows = [];
  }
  const Icon = moduleConfig.icon;
  const records = rows as unknown as ModuleRow[];
  const statuses = records.map(row => String(row.status || ''));
  const sum = (key: string) => records.reduce((total,row) => total + (Number.parseFloat(String(row[key] || '0')) || 0),0);
  const metricsBySlug: Record<string,[string,string,string,string]> = {
    inscriptions: ['Inscriptions actives', String(statuses.filter(x=>['APPROVED','RESERVED','ACTIVE'].includes(x)).length), 'En attente', String(statuses.filter(x=>x==='PENDING').length)],
    apprenantes: ['Apprenantes suivies', String(records.length), 'Parcours actifs', String(statuses.filter(x=>x==='ACTIVE').length)],
    formatrices: ['Formatrices référencées', String(records.length), 'Séances planifiées', String(sum('sessions'))],
    formations: ['Formations publiées', String(statuses.filter(x=>x==='PUBLISHED').length), 'En préparation', String(statuses.filter(x=>x==='DRAFT').length)],
    evenements: ['Événements au calendrier', String(records.length), 'À venir', String(records.filter(row=>row.date instanceof Date && row.date >= new Date()).length)],
    emploi: ['Offres ouvertes', String(statuses.filter(x=>x==='OUVERTE').length), 'Candidatures reçues', String(sum('applications'))],
    finance: ['Paiements encaissés', String(statuses.filter(x=>x==='PAID').length), 'À régulariser', String(statuses.filter(x=>!['PAID','CANCELLED','REFUNDED'].includes(x)).length)],
    facturation: ['Factures émises', String(records.length), 'En retard', String(statuses.filter(x=>x==='EN RETARD').length)],
    certifications: ['Certificats valides', String(statuses.filter(x=>x==='VALIDE').length), 'Révoqués', String(statuses.filter(x=>x==='RÉVOQUÉ').length)],
    crm: ['Interactions consignées', String(records.length), 'Prospects suivis', String(new Set(records.map(x=>x.email)).size)],
    communication: ['Notifications envoyées', String(records.length), 'Non lues', String(statuses.filter(x=>x==='NON LUE').length)],
    documents: ['Documents archivés', String(records.length), 'Stockage utilisé', `${(sum('size')/1024).toFixed(1)} Mo`],
    rapports: ['Indicateurs disponibles', String(records.length), 'Période', 'À ce jour'],
    parametres: ['Comptes utilisateurs', String(records.length), 'Comptes actifs', String(statuses.filter(x=>x==='ACTIF').length)],
  };
  const metric = metricsBySlug[slug] || ['Éléments enregistrés',String(records.length),'Statut','À jour'];
  const cta = slug === 'inscriptions' ? <div className="section-actions">{canCreateCourse&&<CourseCreate trainers={activeTrainerOptions} disabled={databaseUnavailable}/>}<EnrollmentCreate candidates={enrollmentCandidates} courses={enrollmentCourses} disabled={databaseUnavailable}/></div> : null;
  const trainerItems=records.map(row=>({id:String(row.id||''),firstName:String(row.firstName||''),lastName:String(row.lastName||''),email:String(row.email||''),phone:String(row.phone||''),country:String(row.country||''),specialties:String(row.specialties||'').split('|').filter(Boolean),languages:String(row.languages||'').split('|').filter(Boolean),courseIds:String(row.courseIds||'').split('|').filter(Boolean),courseNames:String(row.courseNames||'').split('|').filter(Boolean),sessions:Number(row.sessions||0),active:row.active==='true'})) as TrainerItem[];
  const recordsContent=slug==='formatrices'?<TrainerWorkspace initialItems={trainerItems} courses={trainerCourses} disabled={databaseUnavailable}/>:<ModuleRecords slug={slug} rows={records} title={moduleConfig.title} Icon={Icon}/>;
  return <AdminShell active={moduleConfig.title} adminName={session.user.name || 'Hanen AIB'}><div className="content module-page"><div className="module-crumb"><Link href="/">Dashboard</Link><span>/</span><strong>{moduleConfig.title}</strong></div><div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> AIB MANAGEMENT SYSTEM</div><h1>{moduleConfig.title}</h1><p>{moduleConfig.description}</p></div><div className="module-hero-actions">{cta}<div className="module-title-icon"><Icon size={22}/></div></div></div>{databaseUnavailable&&<section className="demo-banner module-demo-banner" role="status"><span className="module-demo-pill">BASE INDISPONIBLE</span><span>Connexion MySQL/MariaDB indisponible. Aucune donnée fictive n’est affichée; configure la base pour enregistrer les opérations.</span></section>}{slug==='facturation'&&<RevenueSummary periods={revenuePeriods}/>}<section className="metrics module-metrics"><article className="metric-card"><div className="metric-top"><span>{metric[0]}</span><div className="metric-icon gold"><Icon size={17}/></div></div><div className="metric-value">{metric[1]}</div><div className="metric-bottom">{databaseUnavailable?'Base de données indisponible':'D’après les dossiers enregistrés'}</div></article><article className="metric-card"><div className="metric-top"><span>{metric[2]}</span><div className="metric-icon green"><ArrowUpRight size={17}/></div></div><div className="metric-value">{metric[3]}</div><div className="metric-bottom">Indicateur propre à {moduleConfig.title.toLowerCase()}</div></article></section>{recordsContent}<p className="module-footnote">{databaseUnavailable?'Aucune donnée affichée · Reconnecte MySQL/MariaDB pour charger les enregistrements.':`Espace dédié · ${moduleConfig.description}`}</p></div></AdminShell>;
}
