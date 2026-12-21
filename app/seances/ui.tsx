'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Pencil, Plus, Trash2, UserRoundPlus, X } from 'lucide-react';
import {useSearchParams} from 'next/navigation';

type CandidateOption = { id: string; firstName: string; lastName: string };
type TrainerOption = { id: string; user: { firstName: string; lastName: string } | null };
type CourseOption = { id: string; title: string; category: string };
type EnrollmentOption = { id: string; candidate: CandidateOption; course: { id: string; title: string } };
type Assignment = { id: string; candidate: CandidateOption; enrollmentId: string; status: string };
type Slot = { id: string; date: string; slot: 'MORNING'|'AFTERNOON'; location: string|null; occupied: number; capacity: number; remaining: number; computedStatus: string; trainer: TrainerOption; course: CourseOption; assignments: Assignment[] };
type SchedulePayload = { items: Slot[]; trainers: TrainerOption[]; courses: CourseOption[]; enrollments: EnrollmentOption[]; start: string; end: string };

const slotLabel = (slot: string) => slot === 'MORNING' ? '10h00 – 13h00' : '14h00 – 17h00';
const statusLabel = (status: string) => status === 'FULL' ? 'COMPLET' : status === 'AVAILABLE' ? 'DISPONIBLE' : status === 'PLACES_AVAILABLE' ? 'PLACES DISPONIBLES' : status === 'CANCELLED' ? 'ANNULÉ' : status === 'COMPLETED' ? 'TERMINÉ' : status;

export default function SchedulePage() {
  const searchParams=useSearchParams();
  const [date, setDate] = useState(new Date().toISOString().slice(0,10));
  const [view, setView] = useState<'day'|'week'>('week');
  const [payload, setPayload] = useState<SchedulePayload>({items:[],trainers:[],courses:[],enrollments:[],start:date,end:date});
  const [trainerFilter, setTrainerFilter] = useState(searchParams.get('trainerId')||'');
  const [courseFilter, setCourseFilter] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingSlot,setEditingSlot]=useState<Slot|null>(null);
  const [assignTo, setAssignTo] = useState<Slot|null>(null);
  const [move, setMove] = useState<{assignment:Assignment;slot:Slot}|null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams({date,view});
    if (trainerFilter) params.set('trainerId',trainerFilter);
    if (courseFilter) params.set('courseId',courseFilter);
    if (onlyAvailable) params.set('availability','available');
    const response = await fetch(`/api/sessions?${params}`,{cache:'no-store'});
    const result = await response.json();
    if (!response.ok) { setError(result.error||'Impossible de charger le planning.'); return; }
    setError(''); setPayload(result);
  },[date,view,trainerFilter,courseFilter,onlyAvailable]);
  useEffect(()=>{void load()},[load]);

  const enrollmentsForSlot = useMemo(()=>assignTo?payload.enrollments.filter(x=>x.course.id===assignTo.course.id):[],[assignTo,payload.enrollments]);
  const movableTargets = useMemo(()=>move?payload.items.filter(x=>x.course.id===move.slot.course.id&&x.id!==move.slot.id&&x.computedStatus!=='FULL'&&x.computedStatus!=='CANCELLED'&&x.computedStatus!=='COMPLETED'):[],[move,payload.items]);
  function shiftDate(delta:number) { const next=new Date(`${date}T00:00:00.000Z`); next.setUTCDate(next.getUTCDate()+delta*(view==='week'?7:1)); setDate(next.toISOString().slice(0,10)); }

  async function createSession(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError('');
    const form=Object.fromEntries(new FormData(event.currentTarget).entries());
    const response=await fetch('/api/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)});
    const result=await response.json(); setPending(false);
    if(!response.ok){setError(result.error||'Création impossible.');return;}
    setCreateOpen(false); setNotice('Le créneau a été ajouté au planning.'); await load();
  }
  async function editSession(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!editingSlot)return;setPending(true);setError('');const form=Object.fromEntries(new FormData(event.currentTarget).entries());const response=await fetch(`/api/sessions?id=${encodeURIComponent(editingSlot.id)}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)});const result=await response.json().catch(()=>({}));setPending(false);if(!response.ok){setError(result.error||'Modification impossible.');return;}setEditingSlot(null);setNotice('Séance modifiée et planning actualisé.');await load();}
  async function assign(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(!assignTo)return; setPending(true); setError('');
    const form=Object.fromEntries(new FormData(event.currentTarget).entries());
    const response=await fetch('/api/session-assignments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...form,sessionId:assignTo.id})});
    const result=await response.json(); setPending(false);
    if(!response.ok){setError(result.error||'Affectation impossible.');return;}
    setAssignTo(null); setNotice('La candidate a été affectée et les personnes concernées ont été notifiées.'); await load();
  }
  async function updateAssignment(assignmentId:string,action:'CANCEL'|'RESCHEDULE',sessionId?:string) {
    setPending(true);setError('');
    const response=await fetch(`/api/session-assignments?id=${encodeURIComponent(assignmentId)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,sessionId})});
    const result=await response.json();setPending(false);
    if(!response.ok){setError(result.error||'Modification impossible.');return false;}
    setMove(null);setNotice(action==='CANCEL'?'Affectation annulée, la place est libérée.':'Affectation déplacée et planning mis à jour.');await load();return true;
  }
  async function cancelSession(slot:Slot) {
    if(!window.confirm(`Annuler la séance ${slot.course.title} du ${slot.date} ? Les candidates et la formatrice seront notifiées.`))return;
    setPending(true);setError('');
    const response=await fetch(`/api/sessions?id=${encodeURIComponent(slot.id)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'CANCEL'})});
    const result=await response.json();setPending(false);
    if(!response.ok){setError(result.error||'Annulation impossible.');return;}
    setNotice(`${result.cancelledAssignments} affectation(s) annulée(s) et place(s) libérée(s).`);await load();
  }
  const grouped = payload.items.reduce<Record<string,Slot[]>>((acc,item)=>{(acc[item.date] ||= []).push(item);return acc;},{});

  return <div className="content schedule-page"><div className="module-crumb"><Link href="/">Dashboard</Link><span>/</span><strong>Gestion des séances et affectations</strong></div><div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> PLANIFICATION PÉDAGOGIQUE</div><h1>Gestion des séances et affectations</h1><p>Organisez les créneaux et répartissez les candidates en respectant les capacités.</p></div><button className="button primary" onClick={()=>{setError('');setCreateOpen(true)}}><Plus size={16}/> Créer un créneau</button></div>
    {error&&<div className="schedule-alert error-alert" role="alert">{error}</div>}{notice&&<div className="schedule-alert success-alert">{notice}<button onClick={()=>setNotice('')} aria-label="Fermer"><X size={14}/></button></div>}
    <section className="panel schedule-toolbar"><div className="schedule-date-tools"><button className="schedule-arrow" onClick={()=>shiftDate(-1)} aria-label="Période précédente"><ChevronLeft size={17}/></button><label className="schedule-date"><CalendarDays size={15}/><input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><button className="schedule-arrow" onClick={()=>shiftDate(1)} aria-label="Période suivante"><ChevronRight size={17}/></button><button className="schedule-today" onClick={()=>setDate(new Date().toISOString().slice(0,10))}>Aujourd’hui</button></div><div className="schedule-filters"><select value={trainerFilter} onChange={e=>setTrainerFilter(e.target.value)}><option value="">Toutes les formatrices</option>{payload.trainers.map(x=><option key={x.id} value={x.id}>{x.user?`${x.user.firstName} ${x.user.lastName}`:'Formatrice'}</option>)}</select><select value={courseFilter} onChange={e=>setCourseFilter(e.target.value)}><option value="">Toutes les formations</option>{payload.courses.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select><label className="availability-filter"><input type="checkbox" checked={onlyAvailable} onChange={e=>setOnlyAvailable(e.target.checked)}/> Places disponibles</label></div><div className="schedule-view-switch"><button className={view==='day'?'on':''} onClick={()=>setView('day')}>Jour</button><button className={view==='week'?'on':''} onClick={()=>setView('week')}>Semaine</button></div></section>
    <div className="schedule-summary"><span>{payload.items.length} créneau{payload.items.length===1?'':'x'} sur la période</span><span><i className="dot available-dot"/> Disponible <i className="dot partial-dot"/> Places restantes <i className="dot full-dot"/> Complet</span></div>
    {Object.keys(grouped).length?Object.entries(grouped).map(([day,slots])=><section className="schedule-day" key={day}><div className="schedule-day-title"><strong>{new Intl.DateTimeFormat('fr-TN',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${day}T00:00:00Z`))}</strong><span>{slots.length} créneau{slots.length===1?'':'x'}</span></div><div className="schedule-grid">{slots.map(slot=>{const trainer=slot.trainer.user?`${slot.trainer.user.firstName} ${slot.trainer.user.lastName}`:'Formatrice';return <article className={`schedule-slot-card ${slot.computedStatus.toLowerCase()}`} key={slot.id}><div className="schedule-slot-head"><div><strong>{trainer}</strong><span>{slot.course.title}</span></div><span className={`status ${slot.computedStatus==='FULL'?'full-status':slot.computedStatus==='AVAILABLE'?'complete':''}`}>{statusLabel(slot.computedStatus)}</span></div>{slot.computedStatus!=='CANCELLED'&&slot.computedStatus!=='COMPLETED'&&<div className="schedule-card-actions"><button disabled={pending} onClick={()=>{setError('');setEditingSlot(slot)}}><Pencil size={12}/> Modifier</button><button disabled={pending} onClick={()=>void cancelSession(slot)}><Trash2 size={12}/> Annuler la séance</button></div>}<div className="schedule-slot-time"><Clock3 size={15}/><strong>{slotLabel(slot.slot)}</strong><span>{slot.occupied}/{slot.capacity}</span></div><div className="capacity-track"><i style={{width:`${slot.occupied/slot.capacity*100}%`}}/></div><div className="schedule-capacity-caption"><span>{slot.remaining} place{slot.remaining===1?'':'s'} restante{slot.remaining===1?'':'s'}</span><span>Max. 6</span></div>{slot.location&&<div className="schedule-location">{slot.location}</div>}<div className="schedule-candidates"><strong>Candidates affectées</strong>{slot.assignments.length?slot.assignments.map(a=><div className="assigned-candidate" key={a.id}><span className="candidate-mini-avatar">{a.candidate.firstName.slice(0,1)}{a.candidate.lastName.slice(0,1)}</span><span>{a.candidate.firstName} {a.candidate.lastName}</span><button disabled={pending} onClick={()=>setMove({assignment:a,slot})}>Déplacer</button><button disabled={pending} onClick={()=>{if(window.confirm(`Annuler l’affectation de ${a.candidate.firstName} ${a.candidate.lastName} ?`))void updateAssignment(a.id,'CANCEL')}} aria-label="Annuler l’affectation">×</button></div>):<p>Aucune candidate pour ce créneau.</p>}</div><button className="assign-button" disabled={slot.remaining===0||slot.computedStatus==='CANCELLED'||slot.computedStatus==='COMPLETED'} onClick={()=>{setError('');setAssignTo(slot)}}><UserRoundPlus size={15}/> Affecter une candidate</button></article>})}</div></section>):<section className="panel schedule-empty"><div className="module-empty-icon"><CalendarDays size={22}/></div><strong>Aucun créneau planifié sur cette période</strong><p>Créez une séance pour une formatrice affectée à une formation.</p><button className="button secondary" onClick={()=>setCreateOpen(true)}><Plus size={15}/> Créer un créneau</button></section>}
    {editingSlot&&<div className="modal-scrim" onClick={()=>setEditingSlot(null)}><form className="modal schedule-modal" onSubmit={editSession} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setEditingSlot(null)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><Pencil size={17}/></div><h2>Modifier la séance</h2><label>Formation<select name="courseId" required defaultValue={editingSlot.course.id}>{payload.courses.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label><label>Formatrice<select name="trainerId" required defaultValue={editingSlot.trainer.id}>{payload.trainers.map(x=><option key={x.id} value={x.id}>{x.user?`${x.user.firstName} ${x.user.lastName}`:'Formatrice'}</option>)}</select></label><div className="candidate-form-grid"><label>Date<input type="date" name="date" required defaultValue={editingSlot.date}/></label><label>Horaire<select name="slot" defaultValue={editingSlot.slot}><option value="MORNING">10h00 – 13h00</option><option value="AFTERNOON">14h00 – 17h00</option></select></label></div><label>Lieu<input name="location" maxLength={160} defaultValue={editingSlot.location||''}/></label>{error&&<div className="login-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button secondary" onClick={()=>setEditingSlot(null)}>Annuler</button><button className="button primary" disabled={pending}>{pending?'Enregistrement…':'Enregistrer'}</button></div></form></div>}
    {createOpen&&<div className="modal-scrim" onClick={()=>setCreateOpen(false)}><form className="modal schedule-modal" onSubmit={createSession} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setCreateOpen(false)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><CalendarDays size={20}/></div><h2>Nouveau créneau</h2><p>La formatrice doit être affectée à la formation choisie.</p><label>Formation<select name="courseId" required defaultValue=""><option value="" disabled>Choisir une formation</option>{payload.courses.map(x=><option key={x.id} value={x.id}>{x.title} · {x.category}</option>)}</select></label><label>Formatrice<select name="trainerId" required defaultValue=""><option value="" disabled>Choisir une formatrice</option>{payload.trainers.map(x=><option key={x.id} value={x.id}>{x.user?`${x.user.firstName} ${x.user.lastName}`:'Formatrice'}</option>)}</select></label><div className="candidate-form-grid"><label>Date<input type="date" name="date" required defaultValue={date}/></label><label>Horaire<select name="slot" defaultValue="MORNING"><option value="MORNING">10h00 – 13h00</option><option value="AFTERNOON">14h00 – 17h00</option></select></label></div><label>Lieu<input name="location" maxLength={160}/></label><div className="modal-actions"><button type="button" className="button secondary" onClick={()=>setCreateOpen(false)}>Annuler</button><button disabled={pending} className="button primary">{pending?'Création…':'Créer le créneau'}</button></div></form></div>}
    {assignTo&&<div className="modal-scrim" onClick={()=>setAssignTo(null)}><form className="modal schedule-modal" onSubmit={assign} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setAssignTo(null)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><UserRoundPlus size={20}/></div><h2>Affecter une candidate</h2><p>{assignTo.course.title} · {assignTo.date} · {slotLabel(assignTo.slot)} · {assignTo.remaining} place(s)</p><label>Inscription approuvée<select name="enrollmentId" required defaultValue=""><option value="" disabled>Choisir une candidate inscrite</option>{enrollmentsForSlot.map(x=><option value={x.id} key={x.id}>{x.candidate.firstName} {x.candidate.lastName} · {x.course.title}</option>)}</select></label>{!enrollmentsForSlot.length&&<div className="schedule-hint">Aucune inscription approuvée à cette formation. Inscrivez d’abord une candidate.</div>}{error&&<div className="login-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button secondary" onClick={()=>setAssignTo(null)}>Annuler</button><button disabled={pending||!enrollmentsForSlot.length} className="button primary">{pending?'Affectation…':'Confirmer l’affectation'}</button></div></form></div>}
    {move&&<div className="modal-scrim" onClick={()=>setMove(null)}><div className="modal schedule-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setMove(null)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><CalendarDays size={20}/></div><h2>Déplacer la candidate</h2><p>{move.assignment.candidate.firstName} {move.assignment.candidate.lastName} · {move.slot.course.title}</p><label>Nouvelle séance<select id="move-target" defaultValue=""><option value="" disabled>Choisir une place disponible</option>{movableTargets.map(x=><option key={x.id} value={x.id}>{x.date} · {x.trainer.user?`${x.trainer.user.firstName} ${x.trainer.user.lastName}`:'Formatrice'} · {slotLabel(x.slot)} · {x.remaining} place(s)</option>)}</select></label>{error&&<div className="login-error" role="alert">{error}</div>}<div className="modal-actions"><button className="button secondary" onClick={()=>setMove(null)}>Annuler</button><button disabled={pending||!movableTargets.length} className="button primary" onClick={()=>{const id=(document.getElementById('move-target') as HTMLSelectElement).value;if(id)void updateAssignment(move.assignment.id,'RESCHEDULE',id)}}>{pending?'Déplacement…':'Confirmer'}</button></div></div></div>}
  </div>;
}
