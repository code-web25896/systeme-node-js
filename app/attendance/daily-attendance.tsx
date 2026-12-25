'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, CircleCheck, Clock3, UserRoundX, Users } from 'lucide-react';

type AttendanceItem = { id: string; candidate: { id: string; firstName: string; lastName: string; phone: string | null }; course: string; trainer: string; title: string; slot: 'MORNING' | 'AFTERNOON'; status: string; attendance: 'PRESENT' | 'ABSENT' | 'PENDING'; note: string };
type Payload = { date: string; sessions: number; items: AttendanceItem[] };

function shiftDate(value: string, amount: number) {
  const next = new Date(`${value}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + amount);
  return next.toISOString().slice(0, 10);
}

export default function DailyAttendance({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
  const [data, setData] = useState<Payload>({ date: initialDate, sessions: 0, items: [] });
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async (selected: string) => {
    setPending(true); setError('');
    try {
      const response = await fetch(`/api/attendance?date=${encodeURIComponent(selected)}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setError(result.error || 'Impossible de charger cette journée.'); return; }
      setData(result);
    } catch { setError('Connexion au serveur interrompue. Réessaie.'); }
    finally { setPending(false); }
  }, []);
  useEffect(() => { void load(date); }, [date, load]);
  const counts = useMemo(() => ({ present: data.items.filter(item => item.attendance === 'PRESENT').length, absent: data.items.filter(item => item.attendance === 'ABSENT').length, pending: data.items.filter(item => item.attendance === 'PENDING').length }), [data.items]);
  const groups = useMemo(() => (['MORNING', 'AFTERNOON'] as const).map(slot => ({ slot, items: data.items.filter(item => item.slot === slot) })), [data.items]);

  return <section className="daily-attendance panel" aria-labelledby="daily-attendance-title">
    <header className="daily-attendance-head"><div><div className="eyebrow"><span className="live-dot"/> SUIVI QUOTIDIEN</div><h2 id="daily-attendance-title">Pointages</h2><p>Présences enregistrées par les formatrices, séance par séance.</p></div><div className="attendance-date-controls"><button type="button" onClick={() => setDate(value => shiftDate(value, -1))} aria-label="Jour précédent"><ChevronLeft size={17}/></button><label><CalendarDays size={16}/><input type="date" value={date} onChange={event => setDate(event.target.value)}/></label><button type="button" onClick={() => setDate(value => shiftDate(value, 1))} aria-label="Jour suivant"><ChevronRight size={17}/></button></div></header>
    <div className="attendance-summary"><div><Users size={16}/><span>{data.sessions} séance{data.sessions === 1 ? '' : 's'}</span></div><div className="present"><CircleCheck size={16}/><span>{counts.present} présente{counts.present === 1 ? '' : 's'}</span></div><div className="absent"><UserRoundX size={16}/><span>{counts.absent} absente{counts.absent === 1 ? '' : 's'}</span></div><div className="waiting"><Clock3 size={16}/><span>{counts.pending} à pointer</span></div></div>
    {error ? <div className="attendance-empty" role="alert">{error}<button type="button" onClick={() => void load(date)}>Réessayer</button></div> : pending ? <div className="attendance-empty" role="status">Chargement des pointages…</div> : !data.items.length ? <div className="attendance-empty"><CalendarDays size={20}/><strong>Aucun appel enregistré pour cette date</strong><span>Les séances de la journée apparaîtront ici avec leurs candidates.</span></div> : <div className="attendance-session-grid">{groups.map(group => <section className="attendance-slot" key={group.slot}><h3>{group.slot === 'MORNING' ? 'Matin' : 'Après-midi'}<span>{group.slot === 'MORNING' ? '10h00 – 13h00' : '14h00 – 17h00'}</span></h3>{group.items.length ? group.items.map(item => <article className="attendance-session" key={item.id}><div className="attendance-session-title"><div><strong>{item.title}</strong><span>{item.course} · {item.trainer}</span></div><span className={`attendance-state ${item.attendance.toLowerCase()}`}>{item.attendance === 'PRESENT' ? 'Présente' : item.attendance === 'ABSENT' ? 'Absente' : 'À pointer'}</span></div><div className="attendance-candidate"><span className="attendance-avatar">{item.candidate.firstName[0]}{item.candidate.lastName[0]}</span><div><strong>{item.candidate.firstName} {item.candidate.lastName}</strong><small>{item.candidate.phone || 'Téléphone non renseigné'}</small></div>{item.note && <p>{item.note}</p>}</div></article>) : <p className="attendance-slot-empty">Aucune séance.</p>}</section>)}</div>}
  </section>;
}
