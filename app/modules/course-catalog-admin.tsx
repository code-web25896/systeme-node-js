'use client';

import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, ImagePlus, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';

type Trainer = { id: string; firstName: string; lastName: string };
export type AdminCourse = { id: string; title: string; category: string; description: string; imageUrl: string | null; price: string | number; currency: string; durationHours: number | null; status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; trainers: { trainerId: string }[]; _count?: { enrollments: number } };

export default function CourseCatalogAdmin({ courses, trainers }: { courses: AdminCourse[]; trainers: Trainer[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AdminCourse | 'new' | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!imageFile) { setPreviewUrl(''); return; }
    const url = URL.createObjectURL(imageFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  function openEditor(course: AdminCourse | 'new') {
    setError(''); setImageFile(null); setImageUrl(course === 'new' ? '' : course.imageUrl || ''); setEditing(course);
  }
  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] || null;
    setError('');
    if (file && file.size > 6 * 1024 * 1024) { setError('L’image doit faire au maximum 6 Mo.'); event.currentTarget.value = ''; return; }
    setImageFile(file);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form).entries());
    const trainerIds = [...form.querySelectorAll<HTMLInputElement>('input[name="trainerIds"]:checked')].map(x => x.value);
    setPending(true); setError('');
    const isNew = editing === 'new';
    const response = await fetch(isNew ? '/api/courses' : `/api/courses/${editing.id}`, {
      method: isNew ? 'POST' : 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...raw, imageUrl, price: Number(raw.price), durationHours: raw.durationHours ? Number(raw.durationHours) : undefined, trainerIds }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { setPending(false); setError(result.error || 'La formation n’a pas été enregistrée.'); return; }
    const item = result.item as AdminCourse;
    if (imageFile) {
      const body = new FormData(); body.set('file', imageFile);
      const uploaded = await fetch(`/api/courses/${item.id}/image`, { method: 'POST', body });
      const uploadResult = await uploaded.json().catch(() => ({}));
      if (!uploaded.ok) {
        setEditing({ ...item, imageUrl, trainers: trainerIds.map(trainerId => ({ trainerId })) });
        setPending(false); setError(`Formation enregistrée. Image non téléversée : ${uploadResult.error || 'réessaie.'}`); router.refresh(); return;
      }
    } else if (!imageUrl && editing !== 'new' && editing.imageUrl?.startsWith('/api/courses/')) {
      const removed = await fetch(`/api/courses/${item.id}/image`, { method: 'DELETE' });
      if (!removed.ok) { setPending(false); setError('Formation enregistrée, mais l’ancienne image n’a pas pu être retirée.'); router.refresh(); return; }
    }
    setPending(false); setEditing(null); setImageFile(null); router.refresh();
  }

  return <section className="admin-course-catalog panel" id="admin-management">
    <header className="admin-course-catalog-head"><div><div className="eyebrow"><span className="live-dot"/> CATALOGUE DE L’ACADÉMIE</div><h2>Formations disponibles</h2><p>Gère les tarifs, les descriptions, les images et les formatrices associées.</p></div><button className="button primary" onClick={() => openEditor('new')}><Plus size={15}/> Ajouter une formation</button></header>
    {courses.length ? <div className="admin-course-grid">{courses.map(course => <article className={`admin-course-card ${course.status.toLowerCase()}`} key={course.id}>
      {course.imageUrl ? <img src={course.imageUrl} alt={`Image de ${course.title}`}/> : <div className="admin-course-placeholder"><BookOpen size={25}/><span>{course.category}</span></div>}
      <div className="admin-course-body"><div className="admin-course-card-top"><span>{course.category}</span><span className={`admin-course-state ${course.status.toLowerCase()}`}>{course.status === 'PUBLISHED' ? 'Disponible' : course.status === 'DRAFT' ? 'Brouillon' : 'Archivée'}</span></div><h3>{course.title}</h3><p>{course.description}</p><footer><strong>{Number(course.price).toLocaleString('fr-TN')} {course.currency}</strong><span>{course._count?.enrollments || 0} inscription(s)</span></footer><button className="admin-course-edit" onClick={() => openEditor(course)}><Pencil size={14}/> Gérer la formation</button></div>
    </article>)}</div> : <p className="admin-course-empty">Aucune formation. Ajoute une fiche pour la publier dans les inscriptions.</p>}
    {editing && <div className="modal-scrim" onClick={() => setEditing(null)}><form className="modal admin-course-modal" onSubmit={submit} onClick={e => e.stopPropagation()}><button type="button" className="modal-close" onClick={() => setEditing(null)} aria-label="Fermer"><X size={18}/></button><div className="modal-icon"><BookOpen size={18}/></div><h2>{editing === 'new' ? 'Nouvelle formation' : 'Gérer la formation'}</h2><p>Les modifications sont reprises dans les inscriptions et le planning.</p>
      <label>Nom de la formation<input name="title" required minLength={3} maxLength={140} defaultValue={editing === 'new' ? '' : editing.title}/></label><div className="candidate-form-grid"><label>Catégorie<input name="category" required minLength={2} maxLength={100} defaultValue={editing === 'new' ? '' : editing.category}/></label><label>Prix (TND)<input name="price" type="number" required min="0.001" step="0.001" defaultValue={editing === 'new' ? '' : Number(editing.price)}/></label></div><label>Description<textarea name="description" required minLength={8} maxLength={8000} rows={4} defaultValue={editing === 'new' ? '' : editing.description}/></label>
      <div className="course-image-manager"><div className="course-image-preview">{previewUrl || imageUrl ? <img src={previewUrl || imageUrl} alt="Aperçu de l’image de formation"/> : <span><ImagePlus size={22}/> Aperçu de l’image</span>}</div><div className="course-image-controls"><strong>Image de couverture</strong><small>PNG, JPG ou WebP · 6 Mo maximum</small><label className="course-upload-button"><Upload size={14}/>{imageFile ? 'Changer le fichier' : 'Téléverser une image'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={selectImage}/></label>{imageUrl && !imageFile && <button type="button" className="course-image-remove" onClick={() => setImageUrl('')}><Trash2 size={13}/> Retirer l’image</button>}</div></div>
      <label>Ou utiliser une URL d’image<input name="imageUrl" type="url" maxLength={191} placeholder="https://…" value={imageUrl.startsWith('/api/courses/') ? '' : imageUrl} onChange={event => setImageUrl(event.target.value)}/></label><div className="candidate-form-grid"><label>Durée (heures)<input name="durationHours" type="number" min="1" step="1" defaultValue={editing === 'new' ? '' : editing.durationHours || ''}/></label>{editing !== 'new' && <label>État<select name="status" defaultValue={editing.status}><option value="PUBLISHED">Disponible</option><option value="DRAFT">Brouillon</option><option value="ARCHIVED">Archivée</option></select></label>}{editing === 'new' && <input type="hidden" name="status" value="PUBLISHED"/>}</div><fieldset className="admin-course-trainers"><legend>Formatrices associées</legend>{trainers.length ? trainers.map(trainer => <label key={trainer.id}><input type="checkbox" name="trainerIds" value={trainer.id} defaultChecked={editing !== 'new' && editing.trainers.some(x => x.trainerId === trainer.id)}/>{trainer.firstName} {trainer.lastName}</label>) : <span>Aucune formatrice active</span>}</fieldset>
      {error && <div className="login-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button secondary" onClick={() => setEditing(null)}>Fermer</button><button className="button primary" disabled={pending}>{pending ? 'Enregistrement…' : 'Enregistrer la formation'}</button></div></form></div>}
  </section>;
}
