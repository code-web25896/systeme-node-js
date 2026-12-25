'use client';

import { FormEvent, useState } from 'react';
import { Plus, Search, ChevronLeft, ChevronRight, X, UserRoundPlus, Download, Trash2 } from 'lucide-react';
import Link from 'next/link';
import {calculatePaymentBalance} from '@/lib/payment-balance';

type Candidate = { id: string; firstName: string; lastName: string; email: string | null; phone?: string | null; address?:string|null; city?: string | null; country?: string | null; status: string; createdAt: string; course: string; total:string;paid:string;remaining:string; payment:string };
type Course = { id: string; title: string };
const statusLabels: Record<string, string> = { NEW: 'Nouveau', CONTACTED: 'Contactée', APPLICATION_IN_PROGRESS: 'Dossier en cours', APPLICATION_COMPLETE: 'Dossier complet', ACCEPTED: 'Acceptée', ENROLLED: 'Inscrite', REJECTED: 'Refusée', ARCHIVED: 'Archivée' };

export default function CandidatesClient({ initialItems, initialTotal, courses, databaseUnavailable, initialSearch, canManage }: { initialItems: Candidate[]; initialTotal: number; courses: Course[]; databaseUnavailable: boolean; initialSearch: string; canManage: boolean }) {
  const [items, setItems] = useState(initialItems);
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(Math.max(1,Math.ceil(initialTotal/10)));
  const [total, setTotal] = useState(initialTotal);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  async function removeCandidate(item: Candidate) {
    if (!window.confirm(`Supprimer définitivement ${item.firstName} ${item.lastName} ? Ses inscriptions, paiements, factures, présences et affectations seront également supprimés. Cette action est irréversible.`)) return;
    setError(''); setDeletingId(item.id);
    const response = await fetch(`/api/candidates/${item.id}`, { method: 'DELETE' });
    const result = await response.json().catch(() => ({}));
    setDeletingId('');
    if (!response.ok) { setError(result.error || 'Suppression impossible.'); return; }
    setItems(current => current.filter(candidate => candidate.id !== item.id));
    setTotal(current => Math.max(0, current - 1));
  }

  async function load(nextPage = 1, q = search, nextStatus = status) {
    const params = new URLSearchParams({ page: String(nextPage), pageSize: '10' });
    if (q.trim()) params.set('q', q.trim());
    if (nextStatus) params.set('status', nextStatus);
    const response = await fetch(`/api/candidates?${params}`, { cache: 'no-store' });
    if (!response.ok) return;
    const result = await response.json();
    setItems(result.items.map((item: any) => {const enrollment=item.enrollments[0];const balance=enrollment?calculatePaymentBalance(enrollment.priceAtEnrollment,enrollment.payments):null;const paid=balance?.paid||0;return {id:item.id,firstName:item.firstName,lastName:item.lastName,email:item.email,phone:item.phone,city:item.city,country:item.country,status:item.status,createdAt:enrollment?.enrolledAt||item.createdAt,course:enrollment?.course.title||'—',total:enrollment?`${balance!.total.toFixed(3)} ${enrollment.currency}`:'—',paid:enrollment?`${paid.toFixed(3)} ${enrollment.currency}`:'—',remaining:enrollment?`${balance!.remaining.toFixed(3)} ${enrollment.currency}`:'—',payment:!balance?'—':({UNPAID:'Non payé',ADVANCE:'Avance payée',PARTIAL:'Partiellement payé',PAID:'Payé intégralement'}[balance.status])}}));
    setPage(result.page); setPages(result.pages); setTotal(result.total);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setPending(true);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const response = await fetch('/api/candidates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(formData.entries())) });
    const result = await response.json(); setPending(false);
    if (!response.ok) { setError(result.error || 'Une erreur est survenue.'); return; }
    setOpen(false); form.reset(); await load(1);
  }

  return <div className="content candidates-page"><div className="candidate-back"><Link href="/">← Dashboard</Link><span>/</span><strong>Candidates</strong></div><div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> ADMISSIONS</div><h1>Candidates</h1><p>Centralisez les demandes et suivez chaque dossier jusqu’à l’inscription.</p></div><button className="button primary" disabled={databaseUnavailable} onClick={()=>setOpen(true)}><Plus size={16}/> Ajouter une candidate</button></div>{databaseUnavailable&&<section className="panel" role="status" style={{marginBottom:16,borderColor:'#ead8b7',background:'#fffaf0'}}><h2 style={{marginTop:0}}>Base de données indisponible</h2><p style={{marginBottom:0}}>Le serveur MySQL/MariaDB n’est pas démarré. Les dossiers et formations apparaîtront ici dès que la base sera configurée.</p></section>}
    <div className="demo-banner"><UserRoundPlus size={15}/><span><strong>{total} candidates</strong> dans la base · données chargées depuis votre espace de gestion.</span></div>
    {error&&<div className="candidate-delete-error" role="alert">{error}</div>}<section className="panel candidate-table-panel"><div className="panel-head"><div><h2>Toutes les candidates</h2><p>Coordonnées, formation et suivi du paiement</p></div><button className="button secondary export-link" onClick={()=>{window.location.href='/api/candidates/export'}}><Download size={14}/> Exporter</button></div><div className="candidate-filters"><label className="table-search"><Search size={15}/><input value={search} onChange={e=>{setSearch(e.target.value);void load(1,e.target.value,status)}} placeholder="Nom ou adresse e-mail"/></label><select value={status} onChange={e=>{setStatus(e.target.value);void load(1,search,e.target.value)}}><option value="">Tous les statuts</option>{Object.entries(statusLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></div><div className="candidate-table-scroll"><table className="candidate-table"><thead><tr><th>Candidate</th><th>Formation souhaitée</th><th>Localisation</th><th>Statut dossier</th><th>Prix formation</th><th>Montant payé</th><th>Reste</th><th>Statut paiement</th><th>Date inscription</th>{canManage&&<th>Actions</th>}</tr></thead><tbody>{items.map(item=><tr key={item.id}><td><Link className="candidate-name-link" href={`/candidates/${item.id}`}><strong>{item.firstName} {item.lastName}</strong><span>{item.email||'E-mail non renseigné'} · {item.phone||'tél. non renseigné'}</span></Link></td><td>{item.course}</td><td>{[item.city,item.country].filter(Boolean).join(', ')||'—'}</td><td><span className={`status ${item.status==='ACCEPTED'||item.status==='ENROLLED'?'complete':''}`}>{statusLabels[item.status]||item.status}</span></td><td>{item.total}</td><td>{item.paid}</td><td>{item.remaining}</td><td><span className={`status ${item.payment==='Payé intégralement'?'complete':''}`}>{item.payment}</span></td><td>{new Intl.DateTimeFormat('fr-TN',{dateStyle:'medium'}).format(new Date(item.createdAt))}</td>{canManage&&<td><button className="candidate-delete-button" disabled={deletingId===item.id||databaseUnavailable} onClick={()=>void removeCandidate(item)} title={`Supprimer ${item.firstName} ${item.lastName}`} aria-label={`Supprimer ${item.firstName} ${item.lastName}`}><Trash2 size={15}/><span>{deletingId===item.id?'Suppression…':'Supprimer'}</span></button></td>}</tr>)}{!items.length&&<tr><td colSpan={canManage?10:9} className="candidate-empty">Aucune candidate trouvée.</td></tr>}</tbody></table></div><div className="candidate-pagination"><span>{total?`Page ${page} sur ${pages} · ${total} résultat${total>1?'s':''}`:'Aucun résultat'}</span><div><button disabled={page<=1} onClick={()=>void load(page-1)} aria-label="Page précédente"><ChevronLeft size={16}/></button><button disabled={page>=pages} onClick={()=>void load(page+1)} aria-label="Page suivante"><ChevronRight size={16}/></button></div></div></section>
    {open&&<div className="modal-scrim" onClick={()=>setOpen(false)}><form className="modal candidate-modal" onSubmit={create} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setOpen(false)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><UserRoundPlus size={20}/></div><h2>Nouvelle candidate</h2><p>Ajoutez ses coordonnées et créez, si vous le souhaitez, une inscription réelle.</p><div className="candidate-form-grid"><label>Prénom<input name="firstName" required maxLength={80}/></label><label>Nom<input name="lastName" required maxLength={80}/></label></div><label>E-mail (facultatif)<input type="email" name="email" maxLength={254}/></label><label>Téléphone<input name="phone" required maxLength={32} placeholder="+216 …"/></label><label>Adresse<input name="address" required maxLength={191}/></label><div className="candidate-form-grid"><label>Pays<input name="country" maxLength={80}/></label><label>Ville<input name="city" maxLength={100}/></label></div><label>Inscrire à une formation<select name="courseId" defaultValue=""><option value="">Créer le dossier sans inscription</option>{courses.map(course=><option key={course.id} value={course.id}>{course.title}</option>)}</select></label><label>Mode de formation<select name="deliveryMode" defaultValue="IN_PERSON"><option value="IN_PERSON">Présentiel</option><option value="ONLINE">En ligne</option></select></label><div className="candidate-form-grid"><label>Versement initial (TND)<input name="initialPayment" type="number" min="0" step="0.001" defaultValue="0"/></label><label>Mode de paiement<select name="method" defaultValue="CASH"><option value="CASH">Espèces</option><option value="BANK_TRANSFER">Virement</option><option value="CARD">Carte</option><option value="OTHER">Autre</option></select></label></div>{error&&<div className="login-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button secondary" onClick={()=>setOpen(false)}>Annuler</button><button disabled={pending} className="button primary">{pending?'Enregistrement…':'Créer le dossier'}</button></div></form></div>}
  </div>;
}
