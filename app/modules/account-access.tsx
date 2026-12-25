'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, KeyRound, LockKeyhole, Trash2, UserRoundCheck, UserRoundX } from 'lucide-react';

type Kind = 'candidate' | 'trainer';
type Account = { email: string; active: boolean } | null;

export default function AccountAccess({ kind, id, account, profileEmail }: { kind: Kind; id: string; account: Account; profileEmail?: string | null }) {
  const router = useRouter();
  const [current, setCurrent] = useState(account);
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState(profileEmail || '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);
  const noun = kind === 'candidate' ? 'candidate' : 'formatrice';
  const url = kind === 'candidate' ? `/api/candidates/${id}/account` : `/api/trainers/${id}/account`;

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true); setError(''); setNotice('');
    const creating = !current;
    const response = await fetch(url, {
      method: creating ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, ...(kind === 'trainer' && creating ? { email } : {}) }),
    });
    const result = await response.json().catch(() => ({}));
    setPending(false);
    if (!response.ok) { setError(result.error || 'Impossible d’enregistrer le compte.'); return; }
    const saved = result.account as Account;
    setCurrent(saved);
    setPassword('');
    setNotice(creating ? `Accès ${noun} créé.` : 'Mot de passe mis à jour.');
    router.refresh();
  }

  async function toggle() {
    if (!current) return;
    const active = !current.active;
    setPending(true); setError(''); setNotice('');
    const response = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active }) });
    const result = await response.json().catch(() => ({}));
    setPending(false);
    if (!response.ok) { setError(result.error || 'Impossible de modifier le compte.'); return; }
    setCurrent(result.account as Account);
    setNotice(active ? 'Compte réactivé.' : 'Compte désactivé.');
    router.refresh();
  }

  async function remove() {
    if (!current || !window.confirm(`Supprimer définitivement l’accès de ${noun} (${current.email}) ? Le dossier et les séances resteront enregistrés.`)) return;
    setPending(true); setError(''); setNotice('');
    const response = await fetch(url, { method: 'DELETE' });
    const result = await response.json().catch(() => ({}));
    setPending(false);
    if (!response.ok) { setError(result.error || 'Suppression impossible.'); return; }
    setCurrent(null);
    setNotice('Accès supprimé. Le dossier reste conservé.');
    router.refresh();
  }

  return <section className={`account-access ${open?'open':''}`}>
    <button type="button" className="account-access-heading" aria-expanded={open} onClick={()=>setOpen(value=>!value)}><span className="account-access-icon"><KeyRound size={15}/></span><div><strong>{current ? 'Accès au portail' : 'Aucun compte utilisateur'}</strong><small>{current ? current.email : 'Créer un accès individuel'}</small></div>{current&&<span className={`account-access-state ${current.active?'active':'inactive'}`}>{current.active?'Actif':'Désactivé'}</span>}<span className="account-access-manage">Gérer le compte <ChevronDown size={14}/></span></button>
    {open&&<div className="account-access-details"><form className="account-access-form" onSubmit={savePassword}>
      {!current&&kind==='trainer'&&<label>E-mail de connexion<input type="email" value={email} onChange={event=>setEmail(event.target.value)} required maxLength={254}/></label>}
      <label>{current?'Nouveau mot de passe':'Mot de passe initial'}<input type="password" value={password} onChange={event=>setPassword(event.target.value)} required minLength={16} maxLength={128} autoComplete="new-password" placeholder="16 caractères minimum"/></label>
      <button className="button secondary" disabled={pending}><LockKeyhole size={13}/>{pending?'Enregistrement…':current?'Réinitialiser le mot de passe':'Créer le compte'}</button>
    </form>
    {current&&<div className="account-access-actions"><button className="button secondary" disabled={pending} onClick={()=>void toggle()}>{current.active?<UserRoundX size={13}/>:<UserRoundCheck size={13}/>}{current.active?'Désactiver l’accès':'Réactiver l’accès'}</button><button className="account-delete-button" disabled={pending} onClick={()=>void remove()}><Trash2 size={13}/>Supprimer l’accès</button></div>}
    </div>}
    {error&&<p className="account-access-message error" role="alert">{error}</p>}{notice&&<p className="account-access-message" role="status">{notice}</p>}
  </section>;
}
