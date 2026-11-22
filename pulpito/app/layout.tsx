import type { Metadata, Viewport } from 'next';
import { Source_Sans_3, Spectral } from 'next/font/google';
import './globals.css';

const titulo = Spectral({ variable: '--font-titulo', subsets: ['latin'], weight: ['400', '500', '600'], style: ['normal', 'italic'], display: 'swap' });
const corpo = Source_Sans_3({ variable: '--font-corpo', subsets: ['latin'], weight: ['400', '600'], display: 'swap' });

export const metadata: Metadata = {
  title: 'Púlpito',
  description: 'Preparo e gestão de mensagens bíblicas.',
  applicationName: 'Púlpito',
  appleWebApp: { capable: true, title: 'Púlpito', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icone-192.png', apple: '/icone-180.png' },
};

export const viewport: Viewport = { themeColor: '#4a1626', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${corpo.variable}`}>
      <body>{children}</body>
    </html>
  );
}
