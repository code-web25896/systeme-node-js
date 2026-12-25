'use client';

import { signOut } from 'next-auth/react';
import { LogOut } from 'lucide-react';

export default function PortalLogout() {
  return <button type="button" className="portal-logout" onClick={() => void signOut({ callbackUrl: '/connexion' })}><LogOut size={15}/> Déconnexion</button>;
}
