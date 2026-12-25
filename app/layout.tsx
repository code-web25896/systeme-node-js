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
  metadataBase: new URL('https://plateforme.lacademie-internationale.com'),
  applicationName: 'L’Académie Internationale de Beauté',
  title: {
    default: 'L’Académie Internationale de Beauté',
    template: '%s | L’Académie Internationale de Beauté',
  },
  description: 'Découvrez L’Académie Internationale de Beauté à Tunis : des formations professionnelles en esthétique, beauté et bien-être, portées par la passion du métier.',
  icons: {
    icon: [{ url: '/icon.png', type: 'image/png', sizes: '500x500' }],
    apple: [{ url: '/icon.png', type: 'image/png', sizes: '500x500' }],
  },
  openGraph: {
    type: 'website',
    locale: 'fr_TN',
    siteName: 'L’Académie Internationale de Beauté',
    title: 'L’Académie Internationale de Beauté',
    description: 'Des formations professionnelles en esthétique, beauté et bien-être à Tunis. Révélez votre talent et construisez votre avenir dans les métiers de la beauté.',
    url: 'https://plateforme.lacademie-internationale.com',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'L’Académie Internationale de Beauté — formations professionnelles à Tunis' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'L’Académie Internationale de Beauté',
    description: 'Des formations professionnelles en esthétique, beauté et bien-être à Tunis. Révélez votre talent.',
    images: ['/opengraph-image'],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
