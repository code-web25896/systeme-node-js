import type { Metadata } from 'next';
import './styles.css';
import './login.css';
import './candidates.css';
import './candidate-nav.css';
import './modules/module.css';
import './seances/schedule.css';
import './portal.css';
import './portal-profile.css';
import './seances/schedule-cancel.css';

export const metadata: Metadata = {
  title: 'AIB — Académie Internationale de Beauté',
  description: 'Espace de pilotage de l’Académie Internationale de Beauté.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
