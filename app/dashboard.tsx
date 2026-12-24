'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import academyLogo from './logo.png';
import { signOut } from 'next-auth/react';
import { Activity, ArrowDownRight, ArrowUpRight, Bell, BookOpen, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, CreditCard, Download, FileBadge, FileText, GraduationCap, LayoutDashboard, Menu, MoreHorizontal, Plus, Search, Settings, Sparkles, Users, UserRound, UserRoundPlus, X } from 'lucide-react';

const nav = [
  { title: 'ESPACE DE PILOTAGE', items: [['Dashboard', LayoutDashboard], ['Inscriptions', UserRoundPlus], ['Candidates', Users], ['Apprenantes', GraduationCap], ['Formatrices', UserRound]] },
  { title: 'ACADÉMIE', items: [['Formations', BookOpen], ['Masterclass & événements', CalendarDays], ['Séances & affectations', CalendarDays], ['Certifications', FileBadge]] },
  { title: 'DÉVELOPPEMENT', items: [['Emploi & recrutement', Sparkles], ['CRM & prospects', Activity], ['Communication', Bell]] },
  { title: 'GESTION', items: [['Finance', CreditCard], ['Facturation', FileText], ['Documents', FileText], ['Rapports & analytics', Activity]] },
];
const moduleHref: Record<string,string> = { Dashboard: '/', Inscriptions: '/modules/inscriptions', Candidates: '/candidates', Apprenantes: '/modules/apprenantes', Formatrices: '/modules/formatrices', Formations: '/modules/formations', 'Masterclass & événements': '/modules/evenements', 'Séances & affectations': '/seances', 'Emploi & recrutement': '/modules/emploi', Finance: '/modules/finance', Facturation: '/modules/facturation', Certifications: '/modules/certifications', 'CRM & prospects': '/modules/crm', Communication: '/modules/communication', Documents: '/modules/documents', 'Rapports & analytics': '/modules/rapports', Paramètres: '/modules/parametres' };

const metrics = [
  { label: 'Apprenantes actives', value: '248', change: '+12,8%', detail: 'vs. période précédente', icon: GraduationCap, tone: 'gold' },
  { label: 'Candidatures reçues', value: '86', change: '+8,2%', detail: 'vs. période précédente', icon: UserRoundPlus, tone: 'rose' },
  { label: 'Revenus encaissés', value: '48 250', suffix: ' TND', change: '+18,4%', detail: 'vs. période précédente', icon: CreditCard, tone: 'green' },
  { label: 'Taux de conversion', value: '32,6', suffix: '%', change: '+4,1%', detail: 'vs. période précédente', icon: Activity, tone: 'blue' },
];

const registrations = [42, 58, 49, 72, 63, 88, 76, 105, 92, 117, 101, 136];
const months = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
const applicants = [
  { name: 'Sarra Ben Youssef', course: 'Maquillage professionnel', date: 'Aujourd’hui, 10:42', initials: 'SB', color: 'lilac', status: 'À examiner' },
  { name: 'Maya Trabelsi', course: 'Esthétique & soins avancés', date: 'Aujourd’hui, 09:18', initials: 'MT', color: 'peach', status: 'Dossier complet' },
  { name: 'Lina Gharbi', course: 'Nail art & prothésie ongulaire', date: 'Hier, 16:35', initials: 'LG', color: 'mint', status: 'Entretien' },
  { name: 'Nour Haddad', course: 'Maquillage professionnel', date: 'Hier, 14:07', initials: 'NH', color: 'sand', status: 'À examiner' },
];

const events = [
  { day: '22', month: 'DÉC', name: 'Masterclass — Bridal Glow', place: 'Tunis · La Marsa', seats: '18 / 24 inscrites', color: 'event-gold' },
  { day: '28', month: 'DÉC', name: 'Formation — Skin Expert', place: 'Sousse · Centre AIB', seats: '12 / 16 inscrites', color: 'event-rose' },
  { day: '08', month: 'JAN', name: 'Masterclass — Brow Design', place: 'Paris · Studio Élise', seats: '31 / 40 inscrites', color: 'event-blue' },
];

function Chart() {
  const points = registrations.map((v, i) => `${22 + i * 61},${172 - (v / 150) * 135}`).join(' ');
  const area = `22,172 ${points} 693,172`;
  return <div className="chart-wrap"><div className="chart-y"><span>150</span><span>100</span><span>50</span><span>0</span></div><div className="chart-main"><svg viewBox="0 0 715 192" preserveAspectRatio="none" role="img" aria-label="Évolution des inscriptions de janvier à décembre"><defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#c7a66a" stopOpacity=".22"/><stop offset="100%" stopColor="#c7a66a" stopOpacity="0"/></linearGradient></defs>{[37,82,127,172].map(y=><line key={y} x1="0" y1={y} x2="715" y2={y} stroke="#eeeae4" strokeDasharray="4 5"/>)}<polygon points={area} fill="url(#fill)"/><polyline points={points} fill="none" stroke="#b6975f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>{registrations.map((v,i)=><circle key={i} cx={22+i*61} cy={172-(v/150)*135} r={i===11?4:2.2} fill={i===11?'#fff':'#b6975f'} stroke="#b6975f" strokeWidth={i===11?2:0}/>)}</svg><div className="chart-labels">{months.map(m=><span key={m}>{m}</span>)}</div></div></div>;
}

export default function Dashboard({adminName='Hanen AIB'}: {adminName?:string}) {
  const [active, setActive] = useState('Dashboard');
  const [range, setRange] = useState('Cette année');
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const visibleApplicants = applicants.filter(a => `${a.name} ${a.course}`.toLowerCase().includes(search.toLowerCase()));

  return <div className="shell">
    <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
      <div className="brand"><div className="brand-logo-frame"><Image src={academyLogo} alt="Logo de l’Académie Internationale de Beauté" priority/></div><div><strong>AIB</strong><small>MANAGEMENT SYSTEM</small></div><button className="mobile-close" onClick={()=>setMenuOpen(false)} aria-label="Fermer le menu"><X size={18}/></button></div>
      <div className="workspace"><div className="workspace-logo">A</div><div><strong>Académie Internationale</strong><small>de Beauté · Espace admin</small></div><ChevronDown size={15}/></div>
      <nav>{nav.map(group=><section className="nav-group" key={group.title}><h3>{group.title}</h3>{group.items.map(([label, Icon]: any)=><Link key={label} href={moduleHref[label]||'/'} onClick={()=>setMenuOpen(false)} className={`nav-item ${active===label?'selected':''}`}><Icon size={17} strokeWidth={1.7}/><span>{label}</span></Link>)}</section>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><strong>Besoin d’aide ?</strong><p>Notre équipe est là pour vous accompagner.</p><button>Centre d’assistance <span>↗</span></button></div><button className="nav-item settings" onClick={()=>setActive('Paramètres')}><Settings size={17}/> Paramètres</button><div className="sidebar-user"><div className="avatar admin">{adminName.split(' ').slice(0,2).map(x=>x[0]).join('')}</div><div><strong>{adminName}</strong><small>Administratrice</small></div><button className="row-more" title="Se déconnecter" onClick={()=>void signOut({callbackUrl:'/connexion'})} aria-label="Se déconnecter"><MoreHorizontal size={17}/></button></div></div>
    </aside>

    <main className="main"><header className="topbar"><div className="top-left"><button className="mobile-menu" onClick={()=>setMenuOpen(true)} aria-label="Ouvrir le menu"><Menu/></button><div className="breadcrumb"><span>Espace de pilotage</span><ChevronRight size={14}/><strong>{active}</strong></div></div><div className="top-actions"><label className="global-search"><Search size={16}/><input placeholder="Rechercher…"/><kbd>⌘ K</kbd></label><button className="icon-button notification" aria-label="Notifications"><Bell size={18}/><i/></button><div className="top-divider"/><button className="language">FR <ChevronDown size={13}/></button><div className="avatar admin top-avatar">AM</div></div></header>

    <div className="content"><div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> VENDREDI 19 DÉCEMBRE 2026</div><h1>Bonjour {adminName.split(' ')[0]} <span>✳</span></h1><p>Voici ce qui se passe à l’académie aujourd’hui.</p></div><div className="welcome-actions"><button className="button secondary" onClick={()=>setShowCreate(true)}><Plus size={16}/> Nouvelle inscription</button><button className="button primary" onClick={()=>setShowCreate(true)}><Plus size={16}/> Ajouter une candidate</button></div></div>

    <div className="demo-banner"><Sparkles size={15}/><span><strong>Mode démonstration</strong> · Les chiffres présentés sont des exemples et ne proviennent pas d’une base de production.</span><button onClick={()=>{}}>En savoir plus <span>↗</span></button></div>

    <section className="metrics">{metrics.map(m=><article className="metric-card" key={m.label}><div className="metric-top"><span>{m.label}</span><div className={`metric-icon ${m.tone}`}><m.icon size={17} strokeWidth={1.7}/></div></div><div className="metric-value">{m.value}<small>{m.suffix}</small></div><div className="metric-bottom"><span className="change"><ArrowUpRight size={14}/>{m.change}</span><span>{m.detail}</span></div></article>)}</section>

    <section className="primary-grid"><article className="panel enrollment-panel"><div className="panel-head"><div><h2>Évolution des inscriptions</h2><p>Suivez la dynamique de vos candidatures</p></div><button className="select-button" onClick={()=>setRange(range==='Cette année'?'12 derniers mois':'Cette année')}>{range}<ChevronDown size={14}/></button></div><div className="chart-legend"><span><i/> Inscriptions</span><strong>842 <small><ArrowUpRight size={13}/> 12,8%</small></strong></div><Chart/></article>
    <article className="panel conversion-panel"><div className="panel-head"><div><h2>Pipeline des candidates</h2><p>Progression des dossiers en cours</p></div><button className="more-button" aria-label="Plus d’options"><MoreHorizontal size={19}/></button></div><div className="pipeline-total"><strong>186</strong><span>candidates au total</span><span className="change"><ArrowUpRight size={13}/> 8,2%</span></div><div className="funnel">{[['Nouvelles',48,'#d9c7a1'],['Contactées',35,'#c7a66a'],['Dossiers en cours',24,'#b08e55'],['Acceptées',17,'#8b7048']].map(([name,n,color]:any)=><div className="funnel-row" key={name}><div className="funnel-label"><span>{name}</span><strong>{n}</strong></div><div className="funnel-track"><i style={{width:`${n/48*100}%`,background:color}}/></div></div>)}</div><button className="text-link" onClick={()=>setActive('Candidates')}>Voir le pipeline complet <ChevronRight size={15}/></button></article></section>

    <section className="secondary-grid"><article className="panel applicants-panel"><div className="panel-head"><div><h2>Dernières candidatures</h2><p>Les profils récemment ajoutés à votre espace</p></div><button className="text-link" onClick={()=>setActive('Candidates')}>Tout voir <ChevronRight size={15}/></button></div><div className="table-toolbar"><div className="table-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher une candidate…"/></div><button className="filter-button">Filtres <ChevronDown size={14}/></button></div><div className="applicant-list">{visibleApplicants.length?visibleApplicants.map(a=><div className="applicant-row" key={a.name}><div className={`avatar ${a.color}`}>{a.initials}</div><div className="applicant-info"><strong>{a.name}</strong><span>{a.course}</span></div><span className="applicant-date">{a.date}</span><span className={`status ${a.status==='Dossier complet'?'complete':a.status==='Entretien'?'interview':''}`}>{a.status}</span><button className="row-more" aria-label={`Options pour ${a.name}`}><MoreHorizontal size={17}/></button></div>):<div className="empty-state">Aucune candidature ne correspond à « {search} ».</div>}</div><button className="mobile-view-all" onClick={()=>setActive('Candidates')}>Voir toutes les candidatures <ChevronRight size={15}/></button></article>

    <article className="panel events-panel"><div className="panel-head"><div><h2>À venir à l’académie</h2><p>Vos prochains rendez-vous</p></div><button className="icon-button subtle" aria-label="Ouvrir le calendrier"><CalendarDays size={17}/></button></div><div className="event-list">{events.map(e=><div className="event-row" key={e.name}><div className={`event-date ${e.color}`}><strong>{e.day}</strong><span>{e.month}</span></div><div className="event-info"><strong>{e.name}</strong><span>{e.place}</span><div className="event-seats"><span><i/>{e.seats}</span><div><b style={{width:e.day==='22'?'75%':e.day==='28'?'75%':'78%'}}/></div></div></div><button className="row-more" aria-label={`Options pour ${e.name}`}><MoreHorizontal size={17}/></button></div>)}</div><button className="text-link calendar-link" onClick={()=>setActive('Masterclass & événements')}>Calendrier des événements <ChevronRight size={15}/></button></article></section>

    <footer><span>© 2026 Académie Internationale de Beauté</span><span><i/> Tous les systèmes sont opérationnels</span><button><Download size={14}/> Exporter le rapport</button></footer></div></main>

    {menuOpen&&<button className="scrim" onClick={()=>setMenuOpen(false)} aria-label="Fermer le menu"/>}
    {showCreate&&<div className="modal-scrim" onClick={()=>setShowCreate(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setShowCreate(false)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><UserRoundPlus size={20}/></div><h2>Ajouter une candidate</h2><p>Créez un profil et démarrez le suivi de candidature.</p><label>Nom complet<input placeholder="Ex. Amira Ben Ali"/></label><label>Adresse e-mail<input type="email" placeholder="amira@exemple.com"/></label><label>Formation souhaitée<select defaultValue=""><option value="" disabled>Choisir une formation</option><option>Maquillage professionnel</option><option>Esthétique & soins avancés</option><option>Nail art & prothésie ongulaire</option></select></label><div className="modal-actions"><button className="button secondary" onClick={()=>setShowCreate(false)}>Annuler</button><button className="button primary" onClick={()=>setShowCreate(false)}><Check size={15}/> Enregistrer</button></div><small className="modal-note">Prototype d’interface · les données ne sont pas enregistrées.</small></div></div>}
  </div>;
}
