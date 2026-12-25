import Link from 'next/link';
import { Fragment } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import AttendanceActions from './attendance';

export type TrainerWeekSession = {
  id: string;
  date: string;
  slot: 'MORNING' | 'AFTERNOON';
  title: string;
  course: string;
  location: string | null;
  deliveryMode: 'ONLINE' | 'IN_PERSON';
  meetingUrl: string | null;
  status: string;
  assignments: { id: string; firstName: string; lastName: string; status: string }[];
};

function moveWeek(value: string, amount: number) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount * 7);
  return date.toISOString().slice(0, 10);
}

export default function TrainerWeeklySchedule({ sessions, today, weekStart, currentWeekStart, tab = 'planning' }: { sessions: TrainerWeekSession[]; today: string; weekStart: string; currentWeekStart: string; tab?: 'dashboard' | 'planning' }) {
  const start = new Date(`${weekStart}T00:00:00.000Z`);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
  const href = (week: string) => `/espace-formatrice?tab=${tab}&week=${week}`;
  return <section className="trainer-weekly panel" aria-label="Emploi du temps hebdomadaire">
    <header className="trainer-weekly-head"><div><div className="eyebrow"><span className="live-dot"/> PLANNING HEBDOMADAIRE</div><h2>Mes séances cette semaine</h2><p>Vos cours affectés, répartis entre le matin et l’après-midi.</p></div><div className="trainer-week-nav"><Link href={href(moveWeek(weekStart, -1))} aria-label="Semaine précédente"><ChevronLeft size={17}/></Link><Link href={href(currentWeekStart)} className="trainer-week-today"><CalendarDays size={14}/> Cette semaine</Link><Link href={href(moveWeek(weekStart, 1))} aria-label="Semaine suivante"><ChevronRight size={17}/></Link></div></header>
    <div className="trainer-week-scroll"><div className="trainer-week-grid"><div className="trainer-week-corner">Horaires</div>{days.map(day => <div className={`trainer-week-day ${day === today ? 'today' : ''}`} key={day}><strong>{new Intl.DateTimeFormat('fr-TN', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))}</strong><span>{new Intl.DateTimeFormat('fr-TN', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))}</span></div>)}
      {(['MORNING', 'AFTERNOON'] as const).map(slot => <Fragment key={slot}><div className="trainer-week-time"><strong>{slot === 'MORNING' ? 'Matin' : 'Après-midi'}</strong><span>{slot === 'MORNING' ? '10h00 – 13h00' : '14h00 – 17h00'}</span></div>{days.map(day => {
        const daySessions = sessions.filter(item => item.date === day && item.slot === slot);
        return <div className="trainer-week-cell" key={`${day}-${slot}`}>{daySessions.length ? daySessions.map(item => <article className={`trainer-week-session ${item.status === 'CANCELLED' ? 'cancelled' : ''}`} key={item.id}><div className="trainer-week-session-top"><strong>{item.title}</strong><span>{item.status === 'CANCELLED' ? 'Annulée' : item.status === 'COMPLETED' ? 'Terminée' : 'Planifiée'}</span></div><p>{item.course} · {item.deliveryMode==='ONLINE'?'En ligne':'Présentiel'}</p>{item.deliveryMode==='ONLINE'&&item.meetingUrl?<a className="trainer-week-zoom" href={item.meetingUrl} target="_blank" rel="noreferrer">Ouvrir Zoom</a>:item.location&&<small className="trainer-week-location"><MapPin size={12}/>{item.location}</small>}<div className="trainer-week-rollcall"><strong>Appel · {item.assignments.length}/6</strong>{item.assignments.length ? item.assignments.map(candidate => <div className="trainer-week-candidate" key={candidate.id}><span>{candidate.firstName} {candidate.lastName}</span>{item.status === 'CANCELLED' || candidate.status === 'CANCELLED' ? <em className="cancelled">Annulée</em> : day <= today ? <AttendanceActions assignmentId={candidate.id} status={candidate.status}/> : <em>{candidate.status === 'ATTENDED' ? 'Présente' : candidate.status === 'ABSENT' ? 'Absente' : 'À pointer'}</em>}</div>) : <span className="trainer-week-no-candidates">Aucune candidate affectée.</span>}</div></article>) : <span className="trainer-week-empty">—</span>}</div>;
      })}</Fragment>)}</div></div>
  </section>;
}
