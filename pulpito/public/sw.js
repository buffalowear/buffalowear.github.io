// Service worker do Púlpito: guarda o app e a Bíblia no aparelho para uso sem internet.
// O app inteiro é uma única página ("/"), então basta guardar essa página,
// os arquivos de código (/_next/static) e a Bíblia.
const VERSAO = 'pulpito-v1';
const BASE = ['/', '/biblia.json', '/manifest.webmanifest', '/icone-192.png', '/icone-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => Promise.allSettled(BASE.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((nomes) => Promise.all(nomes.filter((n) => n !== VERSAO).map((n) => caches.delete(n)))).then(() => self.clients.claim()),
  );
});

// A página avisa quais arquivos ela carregou antes de o service worker assumir.
self.addEventListener('message', (e) => {
  if (e.data && e.data.tipo === 'guardar' && Array.isArray(e.data.urls)) {
    e.waitUntil(caches.open(VERSAO).then((c) => Promise.allSettled(e.data.urls.map((u) => c.match(u).then((tem) => tem || c.add(u))))));
  }
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Abrir o app: tenta a rede (versão mais nova); sem internet, usa a cópia guardada.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((r) => {
        if (r.ok && url.pathname === '/') { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put('/', copia)); }
        return r;
      }).catch(() => caches.match('/', { ignoreSearch: true }).then((r) => r || Response.error())),
    );
    return;
  }

  // Código, fontes, ícones e Bíblia: usa a cópia guardada; se não houver, baixa e guarda.
  if (url.pathname.startsWith('/_next/static/') || BASE.includes(url.pathname) || /\.(png|woff2?|ico)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((guardado) => guardado || fetch(req).then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
        return r;
      })),
    );
  }
});
