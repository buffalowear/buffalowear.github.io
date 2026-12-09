/* Medição de acessos e de anúncios: Google Analytics, Google Ads e Pixel da Meta.
   Nada é carregado antes de o cliente aceitar no aviso de cookies. Com os três códigos vazios, o arquivo não faz nada
   (nem mostra o aviso). Os códigos abaixo são públicos (aparecem no código de qualquer site), não são senha. */
(function () {
  'use strict';
  var CODIGOS = {
    ga4: 'G-QB875LS3FP',        // Google Analytics: começa com G-
    googleAds: 'AW-18569551542',  // Google Ads: começa com AW-
    metaPixel: '2272728993655004'   // Pixel da Meta: só números
  };
  var CHAVE = 'bw-cookies';   // 'sim' ou 'nao', guardado no aparelho do cliente
  var tem = !!(CODIGOS.ga4 || CODIGOS.googleAds || CODIGOS.metaPixel);
  var ligado = false, fila = [];

  function ler() { try { return localStorage.getItem(CHAVE); } catch (e) { return null; } }
  function guardar(v) { try { localStorage.setItem(CHAVE, v); } catch (e) {} }
  function carregar(src) { var s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s); }
  // mesmo formato de código do catálogo enviado à Meta (ferramentas/gerar-feed.js): produto-cor
  function slug(t) {
    return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function ligar() {
    if (ligado || !tem) return;
    ligado = true;
    if (CODIGOS.ga4 || CODIGOS.googleAds) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      if (CODIGOS.ga4) window.gtag('config', CODIGOS.ga4);
      if (CODIGOS.googleAds) window.gtag('config', CODIGOS.googleAds);
      carregar('https://www.googletagmanager.com/gtag/js?id=' + (CODIGOS.ga4 || CODIGOS.googleAds));
    }
    if (CODIGOS.metaPixel) {
      var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!window._fbq) window._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      carregar('https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', CODIGOS.metaPixel);
      window.fbq('track', 'PageView');
    }
    fila.forEach(enviar);
    fila = [];
  }

  // d: { p: produto do catálogo, cor: índice da cor (opcional), origem: texto }
  function enviar(par) {
    var nome = par[0], d = par[1] || {}, p = d.p;
    var item = p && {
      item_id: p.id, item_name: p.nome, item_brand: p.marca || 'Buffalo Wear', item_category: p.cat,
      item_variant: d.cor != null ? p.cores[d.cor].cor : undefined, price: p.preco || undefined
    };
    var ids = p && (d.cor != null ? [p.cores[d.cor]] : p.cores).map(function (c) { return p.id + '-' + slug(c.cor); });
    var meta = p && { content_type: 'product', content_ids: ids, content_name: p.nome, currency: 'BRL', value: p.preco || 0 };
    var g = window.gtag, f = window.fbq;
    if (nome === 'produto') {
      if (g) g('event', 'view_item', { currency: 'BRL', value: p.preco || 0, items: [item] });
      if (f) f('track', 'ViewContent', meta);
    } else if (nome === 'sacola') {
      if (g) g('event', 'add_to_cart', { currency: 'BRL', value: p.preco || 0, items: [item] });
      if (f) f('track', 'AddToCart', meta);
    } else if (nome === 'whatsapp') {
      if (g) g('event', 'generate_lead', { origem: d.origem || '' });
      if (f) f('track', 'Contact');
    }
  }

  // O site chama medir('produto' | 'sacola' | 'whatsapp', dados). Sem aceite, nada sai do aparelho.
  window.medir = function (nome, d) {
    if (!tem || ler() === 'nao') return;
    if (ligado) enviar([nome, d]); else if (fila.length < 30) fila.push([nome, d]);
  };

  // Clique em qualquer botão de WhatsApp do site
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="wa.me/"]');
    if (a && !e.defaultPrevented) window.medir('whatsapp', { origem: a.id || a.className || 'link' });
  });

  // ---- Aviso de cookies ----
  function aviso() {
    if (document.getElementById('bw-aviso')) return;
    var st = document.createElement('style');
    st.textContent = '#bw-aviso{position:fixed;left:0;right:0;bottom:0;z-index:60;background:#002118;color:#DBD4C4;padding:16px 20px;' +
      'display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;justify-content:center;font:400 13px/1.5 Montserrat,system-ui,sans-serif}' +
      '#bw-aviso p{margin:0;max-width:640px}#bw-aviso a{color:inherit;text-decoration:underline;text-underline-offset:3px}' +
      '#bw-aviso div{display:flex;gap:10px}' +
      '#bw-aviso button{font:600 11px/1 Montserrat,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;padding:12px 18px;' +
      'border:1px solid #DBD4C4;border-radius:0;cursor:pointer;background:transparent;color:#DBD4C4}' +
      '#bw-aviso button[data-ok]{background:#DBD4C4;color:#002118}';
    document.head.appendChild(st);
    var b = document.createElement('div');
    b.id = 'bw-aviso';
    b.setAttribute('role', 'region');
    b.setAttribute('aria-label', 'Aviso de cookies');
    b.innerHTML = '<p>Usamos cookies para contar os acessos ao site e mostrar nossos anúncios para quem passou por aqui. ' +
      '<a href="privacidade.html#cookies">Saiba mais</a>.</p>' +
      '<div><button type="button" data-nao>Recusar</button><button type="button" data-ok>Aceitar</button></div>';
    b.addEventListener('click', function (e) {
      var ok = e.target.closest('[data-ok]'), nao = e.target.closest('[data-nao]');
      if (!ok && !nao) return;
      var antes = ler();
      guardar(ok ? 'sim' : 'nao');
      b.remove();
      if (ok) ligar();
      else { fila = []; if (antes === 'sim') location.reload(); }   // quem tinha aceitado e mudou de ideia: recarrega sem a medição
    });
    document.body.appendChild(b);
  }
  // Link "Mudar minha escolha de cookies" (página de privacidade)
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-cookies]');
    if (el) { e.preventDefault(); if (tem) aviso(); }
  });

  if (!tem) return;
  var escolha = ler();
  if (escolha === 'sim') ligar();
  else if (escolha !== 'nao') {
    if (document.body) aviso(); else document.addEventListener('DOMContentLoaded', aviso);
  }
})();
