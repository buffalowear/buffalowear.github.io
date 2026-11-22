import type { MetadataRoute } from 'next';

// Faz o Púlpito poder ser instalado no celular como um aplicativo.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Púlpito',
    short_name: 'Púlpito',
    description: 'Preparo e gestão de mensagens bíblicas.',
    lang: 'pt-BR',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#4a1626',
    theme_color: '#4a1626',
    icons: [
      { src: '/icone-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icone-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icone-512-mascara.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
