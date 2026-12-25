'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Pencil, Plus, X } from 'lucide-react';

type Trainer = { id: string; firstName: string; lastName: string };
export type AdminCourse = { id: string; title: string; category: string; description: string; imageUrl: string | null; price: string | number; currency: string; durationHours: number | null; status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; trainers: { trainerId: string }[]; _count?: { enrollments: number } };

export default function CourseCatalogAdmin({ courses, trainers }: { courses: AdminCourse[]; trainers: Trainer[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AdminCourse | 'new' | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form).entries());
    const trainerIds = [...form.querySelectorAll<HTMLInputElement>('input[name="trainerIds"]:checked')].map(x => x.value);
    setPending(true); setError('');
    const isNew = editing === 'new';
    const response = await fetch(isNew ? '/api/courses' : `/api/courses/${(editing as AdminCourse).id}`, {
      method: isNew ? 'POST' : 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...raw, price: Number(raw.price), durationHours: raw.durationHours ? Number(raw.durationHours) : undefined, trainerIds }),
    });
    const result = await response.json().catch(() => ({})); setPending(false);
    if (!response.ok) { setError(result.error || 'La formation n’a pas été enregistrée.'); return; }
    setEditing(null); router.refresh();
  }
  return <section className="admin-course-catalog panel">
    <header className="admin-course-catalog-head"><div><div className="eyebrow"><span className="live-dot"/> CATALOGUE DE L’ACADÉMIE</div><h2>Formations disponibles</h2><p>Tarifs, présentation, visuels et formatrices associés.</p></div><button className="button primary" onClick={() => { setError(''); setEditing('new'); }}><Plus size={15}/> Ajouter</button></header>
    {courses.length ? <div className="admin-course-grid">{courses.map(course => <article className={`admin-course-card ${course.status.toLowerCase()}`} key={course.id}>
      {course.imageUrl ? <img src={course.imageUrl} alt=""/> : <div className="admin-course-placeholder"><BookOpen size={25}/><span>{course.category}</span></div>}
      <div className="admin-course-body"><div className="admin-course-card-top"><span>{course.category}</span><span className={`admin-course-state ${course.status.toLowerCase()}`}>{course.status === 'PUBLISHED' ? 'Disponible' : course.status === 'DRAFT' ? 'Brouillon' : 'Archivée'}</span></div><h3>{course.title}</h3><p>{course.description}</p><footer><strong>{Number(course.price).toLocaleString('fr-TN')} {course.currency}</strong><span>{course._count?.enrollments || 0} inscription(s)</span></footer><button className="admin-course-edit" onClick={() => { setError(''); setEditing(course); }}><Pencil size={14}/> Modifier la formation</button></div>
    </article>)}</div> : <p className="admin-course-empty">Aucune formation. Ajoute une formation pour la rendre disponible aux inscriptions.</p>}
    {editing && <div className="modal-scrim" onClick={() => setEditing(null)}><form className="modal admin-course-modal" onSubmit={submit} onClick={e => e.stopPropagation()}><button type="button" className="modal-close" onClick={() => setEditing(null)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><BookOpen size={18}/></div><h2>{editing === 'new' ? 'Ajouter une formation' : 'Modifier la formation'}</h2><p>Cette fiche est réutilisée dans les inscriptions et le planning.</p>
      <label>Intitulé<input name="title" required minLength={3} maxLength={140} defaultValue={editing === 'new' ? '' : editing.title}/></label><div className="candidate-form-grid"><label>Catégorie<input name="category" required minLength={2} maxLength={100} defaultValue={editing === 'new' ? '' : editing.category}/></label><label>Prix (TND)<input name="price" type="number" required min="0.001" step="0.001" defaultValue={editing === 'new' ? '' : Number(editing.price)}/></label></div><label>Description<textarea name="description" required minLength={8} maxLength={8000} rows={4} defaultValue={editing === 'new' ? '' : editing.description}/></label><label>Image (URL)<input name="imageUrl" type="url" maxLength={191} placeholder="https://…" defaultValue={editing === 'new' ? '' : editing.imageUrl || ''}/></label><div className="candidate-form-grid"><label>Durée (heures)<input name="durationHours" type="number" min="1" step="1" defaultValue={editing === 'new' ? '' : editing.durationHours || ''}/></label>{editing !== 'new' && <label>Disponibilité<select name="status" defaultValue={editing.status}><option value="PUBLISHED">Disponible</option><option value="DRAFT">Brouillon</option><option value="ARCHIVED">Archivée</option></select></label>}{editing === 'new' && <input type="hidden" name="status" value="PUBLISHED"/>}</div><fieldset className="admin-course-trainers"><legend>Formatrices</legend>{trainers.length ? trainers.map(trainer => <label key={trainer.id}><input type="checkbox" name="trainerIds" value={trainer.id} defaultChecked={editing !== 'new' && editing.trainers.some(x => x.trainerId === trainer.id)}/>{trainer.firstName} {trainer.lastName}</label>) : <span>Aucune formatrice active</span>}</fieldset>
      {error && <div className="login-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button secondary" onClick={() => setEditing(null)}>Annuler</button><button className="button primary" disabled={pending}>{pending ? 'Enregistrement…' : 'Enregistrer'}</button></div></form></div>}
  </section>;
}
