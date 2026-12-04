/* Gera, a partir de produtos.js:
   - produtos.xml: lido pelo Google (Merchant Center), um item por cor e tamanho (o Google exige em roupas);
   - produtos-meta.xml: lido pela Meta (catálogo do WhatsApp, Instagram e Facebook), um item por cor.
   Roda sozinho no GitHub sempre que produtos.js muda (.github/workflows/feed.yml).
   Para rodar na mão: node ferramentas/gerar-feed.js */
'use strict';
var fs = require('fs');
var path = require('path');

var SITE = 'https://usebuffalo.com.br/';
var raiz = path.join(__dirname, '..');

global.window = {};
require(path.join(raiz, 'produtos.js'));
var produtos = (window.CATALOGO || []).filter(function (p) {
  return p.ativo !== false && p.preco > 0 && p.cores && p.cores.length;
});

// Categorias do Google (google_product_category)
var CATEGORIA_GOOGLE = {
  camisas: '212', polos: '212', camisetas: '212', // Roupas > Camisas e blusas
  bermudas: '207',                                 // Roupas > Shorts
  calcados: '187',                                 // Calçados
  acessorios: '176',                               // Acessórios > Gravatas
  relogios: '201',                                 // Joias > Relógios
  jaquetas: '5598'                                 // Roupas > Agasalhos > Casacos e jaquetas
};
var TIPO = {
  camisas: 'Camisas', polos: 'Polos', camisetas: 'Camisetas', bermudas: 'Bermudas e shorts',
  calcados: 'Calçados', relogios: 'Relógios', acessorios: 'Gravatas', jaquetas: 'Jaquetas'
};

var xml = function (t) {
  return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c];
  });
};
var slug = function (t) {
  return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
};
var foto = function (nome) { return SITE + 'img/p/' + nome + '-g.jpg'; };
var preco = function (v) { return Number(v).toFixed(2) + ' BRL'; };

function gerar(comTamanho) {
var itens = [];
produtos.forEach(function (p) {
  var titulo = p.nome + (p.marca ? ' ' + p.marca : '');
  p.cores.forEach(function (c, i) {
    var tams = comTamanho && c.tam && c.tam.length ? c.tam : [''];
    var link = SITE + '?produto=' + encodeURIComponent(p.id) + (i ? '&cor=' + i : '');
    var extras = (c.extras || p.extras || []).slice(0, 10).map(foto);
    tams.forEach(function (t) {
      var campos = [
        ['g:id', [p.id, slug(c.cor), t ? slug(t) : ''].filter(Boolean).join('-')],
        ['g:item_group_id', p.id],
        ['g:title', titulo + ' ' + c.cor + (t ? ' ' + t : '')],
        ['g:description', p.desc || titulo],
        ['g:link', link],
        ['g:image_link', foto(c.img)]
      ];
      extras.forEach(function (e) { campos.push(['g:additional_image_link', e]); });
      campos = campos.concat([
        ['g:availability', 'in stock'],
        ['g:condition', 'new'],
        ['g:price', preco(p.preco)],
        ['g:brand', p.marca || 'Buffalo Wear'],
        ['g:color', c.cor],
        ['g:size', t || (comTamanho ? 'Único' : (c.tam || []).join(', '))],
        ['g:gender', 'male'],
        ['g:age_group', 'adult'],
        ['g:identifier_exists', 'no'],
        ['g:product_type', TIPO[p.cat] || p.cat],
        ['g:google_product_category', CATEGORIA_GOOGLE[p.cat] || '']
      ]);
      itens.push('    <item>\n' + campos.filter(function (f) { return f[1]; }).map(function (f) {
        return '      <' + f[0] + '>' + xml(f[1]) + '</' + f[0] + '>';
      }).join('\n') + '\n    </item>');
    });
  });
});

return itens;
}

function arquivo(nome, itens) {
var saida = '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n' +
  '  <channel>\n' +
  '    <title>Buffalo Wear</title>\n' +
  '    <link>' + SITE + '</link>\n' +
  '    <description>Produtos da Buffalo Wear, moda masculina em Piumhi-MG</description>\n' +
  itens.join('\n') + '\n' +
  '  </channel>\n</rss>\n';

fs.writeFileSync(path.join(raiz, nome), saida);
console.log(nome + ': ' + produtos.length + ' produtos, ' + itens.length + ' itens.');
}

arquivo('produtos.xml', gerar(true));
arquivo('produtos-meta.xml', gerar(false));
