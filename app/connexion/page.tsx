'use client';

import { FormEvent, useState } from 'react';
import { signIn } from 'next-auth/react';
import Image from 'next/image';
import academyLogo from '../logo.png';
import { ArrowRight, LockKeyhole, Mail, MapPin, Phone } from 'lucide-react';

export default function SignInPage() {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      const result = await signIn('credentials', {
        email: String(form.get('email')).trim().toLowerCase(),
        password: String(form.get('password')),
        redirect: false,
      });
      if (result?.error) {
        setError('Adresse e-mail ou mot de passe invalide.');
        setPending(false);
        return;
      }
      const callback = new URLSearchParams(window.location.search).get('callbackUrl');
      const destination = callback ? new URL(callback, window.location.origin) : new URL('/', window.location.origin);
      window.location.assign(destination.origin === window.location.origin ? destination.href : '/');
    } catch {
      setError('Adresse e-mail ou mot de passe invalide.');
      setPending(false);
    }
  }

  return <main className="login-shell"><section className="login-brand"><div className="login-logo-frame"><Image src={academyLogo} alt="Logo officiel de l’Académie Internationale de Beauté" priority/></div><p className="login-academy-name">L’ACADÉMIE INTERNATIONALE DE BEAUTÉ</p><div className="login-contact-list"><a href="tel:+21695466836"><Phone size={17}/><span><strong>Téléphone</strong><small>+216 95 466 836</small></span></a><a href="mailto:contact@lacademie-internationale.com"><Mail size={17}/><span><strong>E-mail</strong><small>contact@lacademie-internationale.com</small></span></a><a href="https://maps.google.com/?q=Tunis+Belv%C3%A9d%C3%A8re+Tunisie" target="_blank" rel="noreferrer"><MapPin size={17}/><span><strong>Adresse</strong><small>Tunis Belvédère, Tunisie</small></span></a></div></section><section className="login-form-side"><form className="login-card" onSubmit={submit}><div className="login-lock"><LockKeyhole size={19}/></div><span className="login-overline">ESPACE ADMINISTRATEUR</span><h1>Bon retour parmi nous</h1><p>Connectez-vous pour accéder à votre espace de gestion.</p><label>Adresse e-mail<input name="email" type="email" autoComplete="username" required maxLength={254} placeholder="nom@academie.tn"/></label><label>Mot de passe<input name="password" type="password" autoComplete="current-password" required maxLength={128} placeholder="Votre mot de passe"/></label>{error&&<div className="login-error" role="alert">{error}</div>}<button className="login-submit" disabled={pending}>{pending?'Connexion…':'Se connecter'} <ArrowRight size={16}/></button><small>Accès réservé au personnel autorisé.</small></form><footer>© 2026 Académie Internationale de Beauté</footer></section></main>;
}
