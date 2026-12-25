'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, X } from 'lucide-react';

type Option = { id: string; label: string };

export default function EnrollmentCreate({ candidates, courses, disabled = false }: { candidates: Option[]; courses: Option[]; disabled?: boolean }) {
  const router=useRouter();
  const [open,setOpen]=useState(false);
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);
  const [newCandidate,setNewCandidate]=useState(false);
  const [candidateChoice,setCandidateChoice]=useState('');
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setError('');setPending(true);
    const values=Object.fromEntries(new FormData(event.currentTarget).entries());
    const data={...values,candidateId:newCandidate?undefined:values.candidateId,initialPayment:Number(values.initialPayment||0)};
    const response=await fetch('/api/enrollments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const result=await response.json().catch(()=>({}));setPending(false);
    if(!response.ok){setError(result.error||'Impossible de créer cette inscription.');return;}
    setOpen(false);setNewCandidate(false);setCandidateChoice('');router.refresh();
  }
  return <>
    <button className="button primary" disabled={disabled||!courses.length} title={disabled?'Base de données indisponible':!courses.length?'Ajoutez d’abord une formation publiée':'Créer une inscription'} onClick={()=>setOpen(true)}><Plus size={15}/> Nouvelle inscription</button>
    {open&&<div className="modal-scrim" onClick={()=>setOpen(false)}><form className="modal" onSubmit={submit} onClick={event=>event.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setOpen(false)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><Plus size={19}/></div><h2>Nouvelle inscription</h2><p>Le tarif complet crée une facture. Enregistre le versement reçu aujourd’hui pour établir aussi son reçu.</p><label>Candidate<select name="candidateId" required={!newCandidate} value={candidateChoice} onChange={event=>{setCandidateChoice(event.target.value);setNewCandidate(event.target.value==='__new__')}}><option value="" disabled>Choisir une candidate</option>{candidates.map(candidate=><option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}<option value="__new__">+ Créer une nouvelle candidate</option></select></label>{newCandidate&&<div className="candidate-form-grid"><label>Prénom<input name="firstName" required maxLength={80}/></label><label>Nom<input name="lastName" required maxLength={80}/></label><label>Téléphone<input name="phone" required maxLength={32}/></label><label>Adresse<input name="address" required maxLength={191}/></label><label>E-mail (facultatif)<input name="email" type="email" maxLength={254}/></label><label>Ville<input name="city" maxLength={100}/></label><label>Pays<input name="country" maxLength={80}/></label></div>}<label>Formation<select name="courseId" required defaultValue=""><option value="" disabled>Choisir une formation</option>{courses.map(course=><option key={course.id} value={course.id}>{course.label}</option>)}</select></label><label>Mode de formation<select name="deliveryMode" defaultValue="IN_PERSON"><option value="IN_PERSON">Présentiel</option><option value="ONLINE">En ligne</option></select></label><label>Versement initial (TND)<input name="initialPayment" type="number" min="0" step="0.001" defaultValue="0"/></label><label>Date d’inscription<input name="registrationDate" type="date" defaultValue={new Date().toISOString().slice(0,10)}/></label><label>Mode de paiement<select name="method" defaultValue="CASH"><option value="CASH">Espèces</option><option value="BANK_TRANSFER">Virement</option><option value="CARD">Carte</option><option value="OTHER">Autre</option></select></label>{error&&<div className="login-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button secondary" onClick={()=>setOpen(false)}>Annuler</button><button className="button primary" disabled={pending}>{pending?'Création…':'Confirmer l’inscription'}</button></div></form></div>}
  </>;
}
