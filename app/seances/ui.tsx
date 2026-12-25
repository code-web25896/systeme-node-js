'use client';

import { FormEvent, Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Pencil, Plus, Trash2, UserRoundPlus, Users, GraduationCap, CircleCheck, X } from 'lucide-react';
import {useSearchParams} from 'next/navigation';

type CandidateOption = { id: string; firstName: string; lastName: string };
type TrainerOption = { id: string; user: { firstName: string; lastName: string } | null; courses?: { courseId: string }[] };
type CourseOption = { id: string; title: string; category: string };
type EnrollmentOption = { id: string; deliveryMode:'ONLINE'|'IN_PERSON'; candidate: CandidateOption; course: { id: string; title: string } };
type Assignment = { id: string; candidate: CandidateOption; enrollmentId: string; status: string };
type Slot = { id: string; title: string; date: string; slot: 'MORNING'|'AFTERNOON'; status: string; location: string|null; deliveryMode:'ONLINE'|'IN_PERSON'; meetingUrl:string|null; occupied: number; capacity: number; remaining: number; computedStatus: string; trainer: TrainerOption; course: CourseOption; assignments: Assignment[] };
type SchedulePayload = { items: Slot[]; trainers: TrainerOption[]; courses: CourseOption[]; enrollments: EnrollmentOption[]; start: string; end: string };

const slotLabel = (slot: string) => slot === 'MORNING' ? '10h00 – 13h00' : '14h00 – 17h00';
const statusLabel = (status: string) => status === 'FULL' ? 'COMPLET' : status === 'AVAILABLE' ? 'DISPONIBLE' : status === 'PLACES_AVAILABLE' ? 'PLACES DISPONIBLES' : status === 'CANCELLED' ? 'ANNULÉ' : status === 'COMPLETED' ? 'TERMINÉ' : status;

export default function SchedulePage() {
  const searchParams=useSearchParams();
  const [date, setDate] = useState(new Date().toISOString().slice(0,10));
  const [view, setView] = useState<'week'|'month'>('week');
  const [payload, setPayload] = useState<SchedulePayload>({items:[],trainers:[],courses:[],enrollments:[],start:date,end:date});
  const [trainerFilter, setTrainerFilter] = useState(searchParams.get('trainerId')||'');
  const [courseFilter, setCourseFilter] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createCourseId, setCreateCourseId] = useState('');
  const [createTrainerId, setCreateTrainerId] = useState('');
  const [createCandidateIds, setCreateCandidateIds] = useState<string[]>([]);
  const [createDeliveryMode, setCreateDeliveryMode] = useState<'IN_PERSON'|'ONLINE'>('IN_PERSON');
  const [editingSlot,setEditingSlot]=useState<Slot|null>(null);
  const [selectedSlotId,setSelectedSlotId]=useState('');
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
    setError(''); setPayload(result); setSelectedSlotId((current:string)=>result.items.some((item:Slot)=>item.id===current)?current:(result.items[0]?.id||''));
  },[date,view,trainerFilter,courseFilter,onlyAvailable]);
  useEffect(()=>{void load()},[load]);

  const enrollmentsForSlot = useMemo(()=>assignTo?payload.enrollments.filter(x=>x.course.id===assignTo.course.id&&x.deliveryMode===assignTo.deliveryMode):[],[assignTo,payload.enrollments]);
  const trainersForCreate = useMemo(()=>createCourseId?payload.trainers.filter(trainer=>trainer.courses?.some(course=>course.courseId===createCourseId)):[],[createCourseId,payload.trainers]);
  const movableTargets = useMemo(()=>move?payload.items.filter(x=>x.course.id===move.slot.course.id&&x.id!==move.slot.id&&x.computedStatus!=='FULL'&&x.computedStatus!=='CANCELLED'&&x.computedStatus!=='COMPLETED'):[],[move,payload.items]);
  function shiftDate(delta:number) { const next=new Date(`${date}T00:00:00.000Z`); if(view==='week')next.setUTCDate(next.getUTCDate()+delta*7);else{next.setUTCDate(1);next.setUTCMonth(next.getUTCMonth()+delta)} setDate(next.toISOString().slice(0,10)); }

  async function createSession(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError('');
    const formData=new FormData(event.currentTarget);
    const form={...Object.fromEntries(formData.entries()),candidateIds:createCandidateIds};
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
  async function deleteSession(slot:Slot) {
    if(!window.confirm(`Supprimer définitivement la séance « ${slot.title} » du ${slot.date} ? Les affectations et pointages liés seront aussi supprimés. Les personnes concernées seront notifiées.`))return;
    setPending(true);setError('');
    const response=await fetch(`/api/sessions?id=${encodeURIComponent(slot.id)}`,{method:'DELETE'});
    const result=await response.json().catch(()=>({}));setPending(false);
    if(!response.ok){setError(result.error||'Suppression impossible.');return;}
    setSelectedSlotId('');setNotice(`Séance supprimée de la base. ${result.deletedAssignments} affectation(s) et pointage(s) associé(s) supprimé(s).`);await load();
  }
  async function cancelSession(slot:Slot) {
    if(!window.confirm(`Annuler la séance « ${slot.title} » du ${slot.date} ? Son statut sera mis à jour pour l’administration, la formatrice et les candidates.`))return;
    setPending(true);setError('');
    const response=await fetch(`/api/sessions?id=${encodeURIComponent(slot.id)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'CANCEL'})});
    const result=await response.json().catch(()=>({}));setPending(false);
    if(!response.ok){setError(result.error||'Annulation impossible.');return;}
    setNotice(`Séance annulée. Le statut est synchronisé pour ${result.cancelledAssignments} candidate(s), la formatrice et l’administration.`);await load();
  }
  const grouped = payload.items.reduce<Record<string,Slot[]>>((acc,item)=>{(acc[item.date] ||= []).push(item);return acc;},{});
  const weekDays=Array.from({length:7},(_,index)=>{const day=new Date(`${payload.start}T00:00:00.000Z`);day.setUTCDate(day.getUTCDate()+index);return day.toISOString().slice(0,10)});
  const monthStart=new Date(`${payload.start}T00:00:00.000Z`);
  const monthGridStart=new Date(monthStart);monthGridStart.setUTCDate(monthGridStart.getUTCDate()-((monthGridStart.getUTCDay()+6)%7));
  const monthDays=Array.from({length:42},(_,index)=>{const day=new Date(monthGridStart);day.setUTCDate(day.getUTCDate()+index);return day.toISOString().slice(0,10)});
  const calendarDays=view==='week'?weekDays:monthDays;
  const activeCandidates=new Set(payload.items.flatMap(slot=>slot.assignments.map(assignment=>assignment.candidate.id))).size;
  const completedSessions=payload.items.filter(slot=>slot.status==='COMPLETED').length;
  const selectedSlot=payload.items.find(slot=>slot.id===selectedSlotId)||payload.items[0]||null;
  const periodLabel=view==='week'?`Semaine du ${new Intl.DateTimeFormat('fr-TN',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(`${weekDays[0]}T00:00:00Z`))} – ${new Intl.DateTimeFormat('fr-TN',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${weekDays[6]}T00:00:00Z`))}`:new Intl.DateTimeFormat('fr-TN',{month:'long',year:'numeric',timeZone:'UTC'}).format(monthStart);

  return <div className="content schedule-page">
    <div className="module-crumb"><Link href="/">Dashboard</Link><span>/</span><strong>Emploi du temps</strong></div>
    <div className="welcome-row schedule-heading"><div><div className="eyebrow"><span className="live-dot"/> PLANIFICATION PÉDAGOGIQUE</div><h1>Emploi du temps</h1><p>Les séances, formatrices et places disponibles de l’académie.</p></div><button className="button primary" onClick={()=>{setError('');setCreateCourseId('');setCreateTrainerId('');setCreateCandidateIds([]);setCreateDeliveryMode('IN_PERSON');setCreateOpen(true)}}><Plus size={16}/> Nouvelle séance</button></div>
    {error&&<div className="schedule-alert error-alert" role="alert">{error}</div>}{notice&&<div className="schedule-alert success-alert">{notice}<button onClick={()=>setNotice('')} aria-label="Fermer"><X size={14}/></button></div>}
    <section className="schedule-kpis" aria-label="Résumé de la période">
      <article className="schedule-kpi violet"><span className="schedule-kpi-icon"><CalendarDays size={20}/></span><div><small>{view==='week'?'Cette semaine':'Ce mois'}</small><strong>{payload.items.length} <em>séances</em></strong></div></article>
      <article className="schedule-kpi teal"><span className="schedule-kpi-icon"><Users size={20}/></span><div><small>Total candidates affectées</small><strong>{activeCandidates}</strong></div></article>
      <article className="schedule-kpi blue"><span className="schedule-kpi-icon"><GraduationCap size={21}/></span><div><small>Formatrices</small><strong>{payload.trainers.length}</strong></div></article>
      <article className="schedule-kpi rose"><span className="schedule-kpi-icon"><CircleCheck size={20}/></span><div><small>Séances complétées</small><strong>{completedSessions} <em>/ {payload.items.length}</em></strong></div></article>
    </section>
    <section className="schedule-toolbar schedule-toolbar-modern">
      <div className="schedule-period"><button className="schedule-arrow" onClick={()=>shiftDate(-1)} aria-label="Période précédente"><ChevronLeft size={17}/></button><button className="schedule-arrow" onClick={()=>shiftDate(1)} aria-label="Période suivante"><ChevronRight size={17}/></button><CalendarDays size={15}/><strong>{periodLabel}</strong><button className="schedule-today" onClick={()=>setDate(new Date().toISOString().slice(0,10))}>Aujourd’hui</button></div>
      <div className="schedule-toolbar-actions"><div className="schedule-view-switch"><button className={view==='week'?'on':''} onClick={()=>setView('week')}><CalendarDays size={13}/> Vue hebdomadaire</button><button className={view==='month'?'on':''} onClick={()=>setView('month')}><CalendarDays size={13}/> Vue mensuelle</button></div></div>
      <div className="schedule-filters"><select aria-label="Filtrer par formatrice" value={trainerFilter} onChange={e=>setTrainerFilter(e.target.value)}><option value="">Toutes les formatrices</option>{payload.trainers.map(x=><option key={x.id} value={x.id}>{x.user?`${x.user.firstName} ${x.user.lastName}`:'Formatrice'}</option>)}</select><select aria-label="Filtrer par formation" value={courseFilter} onChange={e=>setCourseFilter(e.target.value)}><option value="">Toutes les formations</option>{payload.courses.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select><label className="availability-filter"><input type="checkbox" checked={onlyAvailable} onChange={e=>setOnlyAvailable(e.target.checked)}/> Places disponibles</label></div>
    </section>
    <section className={`schedule-calendar ${view==='month'?'month-view':''}`} aria-label={view==='week'?'Planning hebdomadaire':'Planning mensuel'}>
      <div className="calendar-corner">{view==='week'?'Horaires':'Jour'}</div>
      {view==='week'&&calendarDays.map(day=><div className="calendar-day-head" key={day}><strong>{new Intl.DateTimeFormat('fr-TN',{weekday:'long',timeZone:'UTC'}).format(new Date(`${day}T00:00:00Z`))}</strong><span>{new Intl.DateTimeFormat('fr-TN',{day:'2-digit',month:'2-digit',timeZone:'UTC'}).format(new Date(`${day}T00:00:00Z`))}</span></div>)}
      {view==='week'?<>{(['MORNING','AFTERNOON'] as const).map(slotName=><Fragment key={slotName}><div className="calendar-time-label"><strong>{slotName==='MORNING'?'☀ Matin':'◐ Après-midi'}</strong><span>{slotLabel(slotName)}</span></div>{calendarDays.map(day=>{const slots=(grouped[day]||[]).filter(slot=>slot.slot===slotName);return <div className="calendar-cell" key={`${day}-${slotName}`}>{slots.length?slots.map(slot=><button key={slot.id} onClick={()=>setSelectedSlotId(slot.id)} className={`calendar-session ${slot.computedStatus.toLowerCase()} ${selectedSlot?.id===slot.id?'selected':''}`}><strong>{slot.title}</strong><span>{slot.deliveryMode==='ONLINE'?'En ligne · ':''}{slot.course.title} · {slot.trainer.user?`Mme ${slot.trainer.user.firstName} ${slot.trainer.user.lastName}`:'Formatrice à affecter'}</span><small><Users size={12}/>{slot.occupied} / {slot.capacity}<i>{statusLabel(slot.computedStatus)}</i></small></button>):<span className="calendar-no-session">—</span>}</div>})}</Fragment>)}</>:<>{['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'].map(day=><div className="calendar-day-head" key={day}><strong>{day}</strong></div>)}{calendarDays.map(day=>{const isCurrentMonth=day.slice(0,7)===payload.start.slice(0,7);return <div className={`calendar-month-cell ${isCurrentMonth?'':'outside-month'}`} key={day}><strong className="month-date-number">{new Date(`${day}T00:00:00Z`).getUTCDate()}</strong>{(grouped[day]||[]).map(slot=><button key={slot.id} onClick={()=>setSelectedSlotId(slot.id)} className={`calendar-month-session ${slot.computedStatus.toLowerCase()} ${selectedSlot?.id===slot.id?'selected':''}`}><span>{slot.slot==='MORNING'?'10h':'14h'} · {slot.title}</span><small>{slot.occupied}/{slot.capacity} · {statusLabel(slot.computedStatus)}</small></button>)}</div>})}</>}
    </section>
    {!payload.items.length&&<div className="schedule-calendar-empty"><CalendarDays size={18}/><span>Aucune séance sur cette période et avec ces filtres.</span></div>}
    <div className="schedule-bottom-grid">
      <section className="panel schedule-details"><div className="schedule-details-title"><div><Users size={17}/><strong>Détails de la séance</strong></div><span>{selectedSlot?`${selectedSlot.assignments.length} candidate(s) inscrite(s)`:''}</span></div>
        {selectedSlot?<div className="schedule-detail-content"><div className="schedule-detail-icon"><GraduationCap size={25}/></div><div className="schedule-detail-main"><strong>{selectedSlot.title}</strong><span><GraduationCap size={13}/>{selectedSlot.course.title}</span><span><CalendarDays size={13}/>{new Intl.DateTimeFormat('fr-TN',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${selectedSlot.date}T00:00:00Z`))}</span><span><Clock3 size={13}/>{slotLabel(selectedSlot.slot)}</span><span><GraduationCap size={13}/>{selectedSlot.trainer.user?`Formatrice : ${selectedSlot.trainer.user.firstName} ${selectedSlot.trainer.user.lastName}`:'Formatrice à affecter'}</span>{selectedSlot.deliveryMode==='ONLINE'?<span>En ligne · Zoom</span>:selectedSlot.location&&<span>{selectedSlot.location}</span>}<div className="schedule-detail-actions">{!['CANCELLED','COMPLETED'].includes(selectedSlot.computedStatus)&&<><button onClick={()=>{setError('');setEditingSlot(selectedSlot)}}><Pencil size={13}/> Modifier</button><button onClick={()=>void cancelSession(selectedSlot)}><X size={13}/> Annuler</button></>}<button onClick={()=>void deleteSession(selectedSlot)}><Trash2 size={13}/> Supprimer</button><button disabled={selectedSlot.remaining===0||selectedSlot.computedStatus==='CANCELLED'||selectedSlot.computedStatus==='COMPLETED'} onClick={()=>{setError('');setAssignTo(selectedSlot)}}><UserRoundPlus size={13}/> Affecter une candidate</button></div></div><div className="schedule-detail-candidates"><strong>Candidates inscrites ({selectedSlot.occupied} / {selectedSlot.capacity})</strong>{selectedSlot.assignments.length?<div className="schedule-avatar-list">{selectedSlot.assignments.map(a=><button key={a.id} title={`${a.candidate.firstName} ${a.candidate.lastName} — déplacer`} onClick={()=>setMove({assignment:a,slot:selectedSlot})}>{a.candidate.firstName[0]}{a.candidate.lastName[0]}</button>)}</div>:<p>Aucune candidate affectée à cette séance.</p>}<span className={`schedule-detail-status ${selectedSlot.computedStatus.toLowerCase()}`}>{statusLabel(selectedSlot.computedStatus)}</span></div></div>:<div className="schedule-detail-empty">Sélectionnez une séance dans le calendrier pour voir ses détails.</div>}
      </section>
      <aside className="panel schedule-legend"><strong><Check size={16}/> Légende</strong><div><i className="legend-dot available"/><span><b>Disponible</b><small>Places disponibles</small></span></div><div><i className="legend-dot partial"/><span><b>En cours</b><small>Des places sont occupées</small></span></div><div><i className="legend-dot full"/><span><b>Complet</b><small>Aucune place disponible</small></span></div></aside>
    </div>
    {editingSlot&&<div className="modal-scrim" onClick={()=>setEditingSlot(null)}><form className="modal schedule-modal" onSubmit={editSession} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setEditingSlot(null)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><Pencil size={17}/></div><h2>Modifier la séance</h2><label>Titre de la séance<input name="title" required maxLength={160} defaultValue={editingSlot.title}/></label><label>Formation<select name="courseId" required defaultValue={editingSlot.course.id}>{payload.courses.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label><label>Formatrice<select name="trainerId" required defaultValue={editingSlot.trainer.id}>{payload.trainers.map(x=><option key={x.id} value={x.id}>{x.user?`${x.user.firstName} ${x.user.lastName}`:'Formatrice'}</option>)}</select></label><div className="candidate-form-grid"><label>Date<input type="date" name="date" required defaultValue={editingSlot.date}/></label><label>Horaire<select name="slot" defaultValue={editingSlot.slot}><option value="MORNING">10h00 – 13h00</option><option value="AFTERNOON">14h00 – 17h00</option></select></label></div><label>Mode de séance<select name="deliveryMode" defaultValue={editingSlot.deliveryMode}><option value="IN_PERSON">Présentiel</option><option value="ONLINE">En ligne</option></select></label><label>Lien Zoom (pour une séance en ligne)<input name="meetingUrl" type="url" maxLength={191} defaultValue={editingSlot.meetingUrl||''} placeholder="https://zoom.us/j/…"/></label><label>Lieu (présentiel)<input name="location" maxLength={160} defaultValue={editingSlot.location||''}/></label>{error&&<div className="login-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button secondary" onClick={()=>setEditingSlot(null)}>Annuler</button><button className="button primary" disabled={pending}>{pending?'Enregistrement…':'Enregistrer'}</button></div></form></div>}
    {createOpen&&<div className="modal-scrim" onClick={()=>setCreateOpen(false)}><form className="modal schedule-modal" onSubmit={createSession} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setCreateOpen(false)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><CalendarDays size={20}/></div><h2>Nouvelle séance</h2><p>Relie la séance à une formation, une formatrice et jusqu’à 6 candidates inscrites.</p><label>Titre de la séance<input name="title" required minLength={2} maxLength={160} placeholder="Ex. Atelier pratique — soins du visage"/></label><label>Formation<select name="courseId" required value={createCourseId} onChange={event=>{setCreateCourseId(event.target.value);setCreateTrainerId('');setCreateCandidateIds([])}}><option value="" disabled>Choisir une formation</option>{payload.courses.map(x=><option key={x.id} value={x.id}>{x.title} · {x.category}</option>)}</select></label><label>Formatrice<select name="trainerId" required value={createTrainerId} onChange={event=>setCreateTrainerId(event.target.value)}><option value="" disabled>{createCourseId?"Choisir une formatrice liée à cette formation":"Choisir d’abord une formation"}</option>{trainersForCreate.map(x=><option key={x.id} value={x.id}>{x.user?`${x.user.firstName} ${x.user.lastName}`:'Formatrice'}</option>)}</select></label><div className="candidate-form-grid"><label>Date<input type="date" name="date" required defaultValue={date}/></label><label>Horaire<select name="slot" defaultValue="MORNING"><option value="MORNING">10h00 – 13h00</option><option value="AFTERNOON">14h00 – 17h00</option></select></label></div><label>Mode de séance<select name="deliveryMode" value={createDeliveryMode} onChange={event=>{setCreateDeliveryMode(event.target.value as 'IN_PERSON'|'ONLINE');setCreateCandidateIds([])}}><option value="IN_PERSON">Présentiel</option><option value="ONLINE">En ligne</option></select></label><label>Lien Zoom (pour une séance en ligne)<input name="meetingUrl" type="url" maxLength={191} placeholder="https://zoom.us/j/…"/></label><label>Lieu (présentiel)<input name="location" maxLength={160}/></label><fieldset className="schedule-candidate-picker" disabled={!createCourseId}><legend>Candidates inscrites à cette formation · {createCandidateIds.length}/6</legend>{payload.enrollments.filter(enrollment=>enrollment.course.id===createCourseId&&enrollment.deliveryMode===createDeliveryMode).length?payload.enrollments.filter(enrollment=>enrollment.course.id===createCourseId&&enrollment.deliveryMode===createDeliveryMode).map(enrollment=><label key={enrollment.id}><input type="checkbox" checked={createCandidateIds.includes(enrollment.candidate.id)} disabled={!createCandidateIds.includes(enrollment.candidate.id)&&createCandidateIds.length>=6} onChange={event=>setCreateCandidateIds(current=>event.target.checked?[...current,enrollment.candidate.id]:current.filter(id=>id!==enrollment.candidate.id))}/><span>{enrollment.candidate.firstName} {enrollment.candidate.lastName}</span></label>):<p>{createCourseId?"Aucune candidate n’a d’inscription approuvée à cette formation.":"Choisis d’abord une formation."}</p>}</fieldset>{createCandidateIds.length===6&&<div className="schedule-hint">Capacité maximale atteinte : 6 candidates.</div>}<div className="modal-actions"><button type="button" className="button secondary" onClick={()=>setCreateOpen(false)}>Annuler</button><button disabled={pending} className="button primary">{pending?'Création…':'Créer le créneau'}</button></div></form></div>}
    {assignTo&&<div className="modal-scrim" onClick={()=>setAssignTo(null)}><form className="modal schedule-modal" onSubmit={assign} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setAssignTo(null)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><UserRoundPlus size={20}/></div><h2>Affecter une candidate</h2><p>{assignTo.course.title} · {assignTo.date} · {slotLabel(assignTo.slot)} · {assignTo.remaining} place(s)</p><label>Inscription approuvée<select name="enrollmentId" required defaultValue=""><option value="" disabled>Choisir une candidate inscrite</option>{enrollmentsForSlot.map(x=><option value={x.id} key={x.id}>{x.candidate.firstName} {x.candidate.lastName} · {x.course.title} · {x.deliveryMode==='ONLINE'?'En ligne':'Présentiel'}</option>)}</select></label>{!enrollmentsForSlot.length&&<div className="schedule-hint">Aucune inscription approuvée à cette formation. Inscrivez d’abord une candidate.</div>}{error&&<div className="login-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button secondary" onClick={()=>setAssignTo(null)}>Annuler</button><button disabled={pending||!enrollmentsForSlot.length} className="button primary">{pending?'Affectation…':'Confirmer l’affectation'}</button></div></form></div>}
    {move&&<div className="modal-scrim" onClick={()=>setMove(null)}><div className="modal schedule-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setMove(null)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><CalendarDays size={20}/></div><h2>Déplacer la candidate</h2><p>{move.assignment.candidate.firstName} {move.assignment.candidate.lastName} · {move.slot.title}</p><label>Nouvelle séance<select id="move-target" defaultValue=""><option value="" disabled>Choisir une place disponible</option>{movableTargets.map(x=><option key={x.id} value={x.id}>{x.date} · {x.trainer.user?`${x.trainer.user.firstName} ${x.trainer.user.lastName}`:'Formatrice'} · {slotLabel(x.slot)} · {x.remaining} place(s)</option>)}</select></label>{error&&<div className="login-error" role="alert">{error}</div>}<div className="modal-actions"><button className="button secondary" onClick={()=>setMove(null)}>Annuler</button><button disabled={pending||!movableTargets.length} className="button primary" onClick={()=>{const id=(document.getElementById('move-target') as HTMLSelectElement).value;if(id)void updateAssignment(move.assignment.id,'RESCHEDULE',id)}}>{pending?'Déplacement…':'Confirmer'}</button></div></div></div>}
  </div>;
}
