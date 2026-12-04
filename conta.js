/* Buffalo Wear · Minha conta e cashback.
   Enquanto CONFIG.supabaseUrl estiver vazio, a página roda em DEMONSTRAÇÃO, com dados de exemplo.
   Com o banco configurado, as mesmas telas passam a usar os dados reais. */
(function () {
  'use strict';

  var CONFIG = {
    supabaseUrl: 'https://nqlwugdrabcszcvstoyq.supabase.co',
    supabaseKey: 'sb_publishable_o6_bdFBAKdJl5cQm6UbQ8g_iLVHiR75',   // chave pública, pode ficar no site
    whatsapp: '5537998635977',
    diasAviso: 15           // crédito que vence em até N dias aparece como "vencendo"
  };
  // conta.html?demo=1 abre a demonstração com dados de exemplo, sem tocar no banco.
  var DEMO = !CONFIG.supabaseUrl || /[?&]demo=1/.test(location.search);
  // Chegou pelo link de "esqueci minha senha" do e-mail (lido antes de o Supabase limpar o endereço).
  var RECUPERANDO = /type=recovery/.test(location.hash);

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var dinheiro = function (v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  var soNumeros = function (t) { return String(t).replace(/\D/g, ''); };
  var dataBR = function (iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; };
  var hojeISO = function () { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  var diasAte = function (iso) { return Math.round((new Date(iso + 'T00:00:00') - new Date(hojeISO() + 'T00:00:00')) / 86400000); };
  var maisDias = function (n) { var d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };

  function cpfValido(cpf) {
    cpf = soNumeros(cpf);
    if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
    for (var t = 9; t < 11; t++) {
      var soma = 0;
      for (var i = 0; i < t; i++) soma += Number(cpf[i]) * (t + 1 - i);
      if (((soma * 10) % 11) % 10 !== Number(cpf[t])) return false;
    }
    return true;
  }
  // Devolve {tipo:'cpf'|'celular', valor} ou null
  function lerDocumento(texto) {
    var n = soNumeros(texto);
    if (n.length === 11 && cpfValido(n)) return { tipo: 'cpf', valor: n };
    if (n.length === 11 && n[2] === '9') return { tipo: 'celular', valor: n };
    if (n.length === 10) return { tipo: 'celular', valor: n };
    return null;
  }

  // ---------- Dados de exemplo (só na demonstração) ----------
  var EXEMPLO = {
    nome: 'Cliente Exemplo', email: '',
    creditos: [
      { compra: maisDias(-6), valor: 298.00, cashback: 14.90, vence: maisDias(24), usado: 0 },
      { compra: maisDias(-21), valor: 198.00, cashback: 9.90, vence: maisDias(9), usado: 0 },
      { compra: maisDias(-48), valor: 249.00, cashback: 12.45, vence: maisDias(-18), usado: 12.45 },
      { compra: maisDias(-95), valor: 139.00, cashback: 6.95, vence: maisDias(-65), usado: 0 }
    ],
    compras: [
      { data: maisDias(-6), valor: 298.00, itens: 'Tênis Democrata Jake · Caramelo · 41' },
      { data: maisDias(-21), valor: 198.00, itens: 'Bermuda Classic Sarja · Areia · 42' },
      { data: maisDias(-48), valor: 249.00, itens: 'Camisa Social Stretch · Branca · 3' },
      { data: maisDias(-95), valor: 139.00, itens: 'Polo Piquet · Marinho · M' }
    ]
  };

  // ---------- Camada de dados: demonstração ou Supabase ----------
  var sb = (!DEMO && window.supabase) ? window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey) : null;
  // Todas as ações passam pela função de servidor "conta". Erro vem como { erro: 'codigo' }.
  function chamar(acao, corpo) {
    var envio = { acao: acao };
    Object.keys(corpo || {}).forEach(function (k) { envio[k] = corpo[k]; });
    return sb.functions.invoke('conta', { body: envio }).then(function (r) {
      if (r.error || !r.data) throw new Error('falha');
      if (r.data.erro) throw new Error(r.data.erro);
      return r.data;
    });
  }
  var PASSE = 'buffalo-passe';   // guarda o passe do código enquanto o cliente vai ao Google e volta
  var MENSAGENS = {
    usar_cpf: 'Tem mais de um cadastro com esse celular. Digite o CPF.',
    sem_celular: 'Seu cadastro está sem celular. Fale com a loja pelo WhatsApp para atualizar.',
    limite: 'Muitos pedidos de código agora. Tente de novo em alguns minutos.',
    espera: 'Muitas tentativas. Espere 15 minutos e tente de novo.',
    email: 'Esse e-mail já está em uso em outra conta. Use outro e-mail.',
    passe: 'O tempo para concluir acabou. Peça um novo código.',
    vinculo: 'Essa conta Google já está ligada a outro cadastro.',
    ja_tem: 'Você já tem cadastro. Entre com sua senha ou use "Esqueci minha senha".'
  };
  function textoErro(e, padrao) { return MENSAGENS[e && e.message] || padrao; }
  var API = DEMO ? {
    sessao: function () { return Promise.resolve(null); },
    entrar: function () { return Promise.resolve(EXEMPLO); },
    entrarGoogle: function () { return Promise.resolve(EXEMPLO); },
    // Na demonstração, CPF/celular terminado em 0 simula "não encontrado".
    procurar: function (doc) { return Promise.resolve(/0$/.test(doc.valor) ? { encontrado: false } : { encontrado: true, telefone: '(37) 9••••-••77' }); },
    confirmar: function (doc, codigo) { return codigo === '123456' ? Promise.resolve({ nome: 'Cliente Exemplo', email: '' }) : Promise.reject(new Error('codigo')); },
    concluir: function () { return Promise.resolve(EXEMPLO); },
    preCadastrar: function () { return Promise.resolve({ telefone: '(37) 9••••-••77' }); },
    meusDados: function () { return Promise.resolve(EXEMPLO); },
    esqueci: function () { return Promise.resolve(); },
    novaSenha: function () { return Promise.resolve(EXEMPLO); },
    sair: function () { return Promise.resolve(); }
  } : {
    sessao: function () { return sb.auth.getSession().then(function (r) { return r.data.session; }); },
    entrar: function (login, senha) { return chamar('entrar', { login: login, senha: senha }).then(function (d) { return sb.auth.setSession(d.sessao); }).then(API.meusDados); },
    entrarGoogle: function () {
      if (estado.token) sessionStorage.setItem(PASSE, estado.token);
      return sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }).then(function (r) { if (r.error) throw new Error('falha'); });
    },
    procurar: function (doc) { return chamar('primeiro-acesso', { doc: doc }); },
    confirmar: function (doc, codigo) { return chamar('confirmar-codigo', { doc: doc, codigo: codigo }); },
    concluir: function (dados) { return chamar('concluir-cadastro', dados).then(function (d) { return sb.auth.setSession(d.sessao); }).then(API.meusDados); },
    // Liga o login do Google (já feito) ao cadastro confirmado pelo código.
    vincular: function (token, aceite) { return chamar('concluir-cadastro', { token: token, vincular: true, aceite: aceite }).then(API.meusDados); },
    preCadastrar: function (dados) { return chamar('pre-cadastro', dados); },
    meusDados: function () { return sb.rpc('meu_cashback').then(function (r) { if (r.error) throw new Error('falha'); return r.data; }); },
    // Link de senha nova por e-mail (grátis). Não revela se o e-mail tem cadastro.
    esqueci: function (email) { return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }).then(function () {}); },
    novaSenha: function (senha) { return sb.auth.updateUser({ password: senha }).then(function (r) { if (r.error) throw new Error('falha'); }).then(API.meusDados); },
    sair: function () { return sb.auth.signOut(); }
  };

  // ---------- Telas ----------
  var estado = { doc: null, token: null, google: false };   // google = entrou com Google e falta ligar ao cadastro
  function modoGoogle(sim) {
    estado.google = sim;
    ['label[for="sn-email"]', '#sn-email', 'label[for="sn-senha"]', '#sn-senha', '#tela-senha .ou', '#sn-google'].forEach(function (s) { $(s).hidden = sim; });
    $('#tela-senha .conta-apoio').lastChild.textContent = sim ? '. Falta só confirmar para ligar sua conta Google ao cadastro.' : '. Confirme seu e-mail e escolha uma senha para entrar das próximas vezes.';
    $('#t-senha').textContent = sim ? 'Tudo certo' : 'Crie sua senha';
    $('#t-primeiro').textContent = sim ? 'Falta ligar ao seu cadastro' : 'Vamos achar seu cadastro';
  }
  function ir(id) {
    $$('main > section').forEach(function (s) { s.hidden = s.id !== id; });
    $('#btn-sair').hidden = id !== 'tela-painel';
    var foco = $('#' + id + ' input, #' + id + ' h1');
    window.scrollTo(0, 0);
    if (foco && foco.tagName === 'INPUT') foco.focus();
  }
  function erro(id, texto) { var e = $(id); e.textContent = texto || ''; e.hidden = !texto; }
  var relogio;
  function recado(texto) {
    var r = $('#recado'); r.textContent = texto; r.classList.add('ativo');
    clearTimeout(relogio); relogio = setTimeout(function () { r.classList.remove('ativo'); }, 3000);
  }
  function ocupado(form, sim) { var b = form.querySelector('button[type="submit"]'); b.disabled = sim; b.style.opacity = sim ? .6 : 1; }

  function situacao(c) {
    var resta = c.cashback - c.usado;
    if (resta <= 0.004) return { chave: 'usado', texto: 'Usado', resta: 0 };
    var d = diasAte(c.vence);
    if (d < 0) return { chave: 'vencido', texto: 'Vencido', resta: 0 };
    if (d <= CONFIG.diasAviso) return { chave: 'vencendo', texto: d === 0 ? 'Vence hoje' : 'Vence em ' + d + (d === 1 ? ' dia' : ' dias'), resta: resta };
    return { chave: 'disponivel', texto: 'Disponível', resta: resta };
  }
  function mostrarPainel(d) {
    $('#pn-nome').textContent = d.nome.split(' ')[0];
    var saldo = 0, usado = 0, proximo = null;
    var linhas = d.creditos.map(function (c) {
      var s = situacao(c);
      saldo += s.resta; usado += c.usado;
      if (s.resta > 0) {
        if (!proximo || c.vence < proximo.vence) proximo = { vence: c.vence, valor: s.resta };
        else if (c.vence === proximo.vence) proximo.valor += s.resta;
      }
      return '<tr><td>' + dataBR(c.compra) + '</td><td>' + dinheiro(c.valor) + '</td><td>' + dinheiro(c.cashback) + '</td><td>' + dataBR(c.vence) +
        '</td><td><span class="etiqueta ' + s.chave + '">' + esc(s.texto) + '</span></td></tr>';
    });
    $('#pn-saldo').textContent = dinheiro(saldo);
    $('#pn-usado').textContent = dinheiro(usado);
    $('#pn-qtd').textContent = d.compras.length;
    $('#pn-prox').textContent = proximo ? dataBR(proximo.vence) : '—';
    $('#pn-vence').textContent = proximo ? dinheiro(proximo.valor) + ' vencem em ' + dataBR(proximo.vence) + '.' : 'Compre na loja para gerar cashback.';
    $('#pn-creditos').innerHTML = linhas.join('') || '<tr><td colspan="5">Nenhum cashback gerado ainda.</td></tr>';
    $('#pn-compras').innerHTML = d.compras.map(function (c) {
      return '<li><span class="data">' + dataBR(c.data) + '</span><span class="itens">' + esc(c.itens) + '</span><span class="valor">' + dinheiro(c.valor) + '</span></li>';
    }).join('');
    $('#pn-vazio').hidden = d.compras.length > 0;
    ir('tela-painel');
  }

  // ---------- Eventos ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ir]');
    if (b) ir(b.dataset.ir);
  });
  $$('[data-zap]').forEach(function (a) {
    a.href = 'https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent(a.dataset.zap);
    a.target = '_blank'; a.rel = 'noopener';
  });

  $('#form-entrar').addEventListener('submit', function (e) {
    e.preventDefault();
    var login = $('#en-doc').value.trim(), senha = $('#en-senha').value;
    if (!login || !senha) return erro('#en-erro', 'Preencha o CPF ou e-mail e a senha.');
    erro('#en-erro'); ocupado(this, true);
    var f = this;
    API.entrar(login, senha).then(mostrarPainel).catch(function (e) { erro('#en-erro', textoErro(e, 'CPF, e-mail ou senha não conferem. Se é sua primeira vez, use "Primeiro acesso".')); }).then(function () { ocupado(f, false); });
  });
  $('#btn-google').addEventListener('click', function () {
    API.entrarGoogle().then(function (d) { if (d && d.creditos) mostrarPainel(d); }).catch(function () { erro('#en-erro', 'Não deu para entrar com o Google agora. Tente de novo.'); });
  });

  $('#form-primeiro').addEventListener('submit', function (e) {
    e.preventDefault();
    var doc = lerDocumento($('#pr-doc').value);
    if (!doc) return erro('#pr-erro', 'Digite um CPF válido ou um celular com DDD.');
    erro('#pr-erro'); ocupado(this, true);
    var f = this;
    estado.doc = doc;
    API.procurar(doc).then(function (r) {
      if (!r.encontrado) {
        if (doc.tipo === 'cpf') $('#nv-cpf').value = $('#pr-doc').value; else $('#nv-cel').value = $('#pr-doc').value;
        return ir('tela-novo');
      }
      $('#cd-telefone').textContent = r.telefone;
      ir('tela-codigo');
    }).catch(function (e) { erro('#pr-erro', textoErro(e, 'Não conseguimos enviar o código agora. Tente de novo em alguns minutos.')); }).then(function () { ocupado(f, false); });
  });

  $('#form-codigo').addEventListener('submit', function (e) {
    e.preventDefault();
    var codigo = soNumeros($('#cd-codigo').value);
    if (codigo.length !== 6) return erro('#cd-erro', 'O código tem 6 números.');
    erro('#cd-erro'); ocupado(this, true);
    var f = this;
    API.confirmar(estado.doc, codigo).then(function (r) {
      estado.token = r.token || null;
      $('#sn-nome').textContent = r.nome.split(' ')[0];
      $('#sn-email').value = r.email || '';
      ir('tela-senha');
    }).catch(function () { erro('#cd-erro', 'Código incorreto ou vencido. Confira ou peça outro.'); }).then(function () { ocupado(f, false); });
  });
  $('#cd-reenviar').addEventListener('click', function () {
    API.procurar(estado.doc).then(function () { recado('Enviamos outro código.'); }).catch(function () { recado('Não deu para reenviar agora.'); });
  });

  $('#form-senha').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('#sn-email').value.trim(), senha = $('#sn-senha').value;
    if (!estado.google) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erro('#sn-erro', 'Digite um e-mail válido.');
      if (senha.length < 8) return erro('#sn-erro', 'A senha precisa ter pelo menos 8 caracteres.');
    }
    erro('#sn-erro'); ocupado(this, true);
    var f = this, aceite = $('#sn-aceite').checked;
    (estado.google ? API.vincular(estado.token, aceite) : API.concluir({ token: estado.token, email: email, senha: senha, aceite: aceite }))
      .then(function (d) { estado.token = null; modoGoogle(false); recado('Cadastro concluído.'); mostrarPainel(d); })
      .catch(function (e) { erro('#sn-erro', textoErro(e, 'Não deu para concluir agora. Tente de novo.')); }).then(function () { ocupado(f, false); });
  });
  $('#sn-google').addEventListener('click', function () {
    API.entrarGoogle().then(function (d) { if (d && d.creditos) mostrarPainel(d); });
  });

  $('#form-novo').addEventListener('submit', function (e) {
    e.preventDefault();
    var nome = $('#nv-nome').value.trim(), cpf = soNumeros($('#nv-cpf').value), cel = soNumeros($('#nv-cel').value);
    if (nome.split(/\s+/).length < 2) return erro('#nv-erro', 'Digite seu nome completo.');
    if (!cpfValido(cpf)) return erro('#nv-erro', 'CPF inválido. Confira os números.');
    if (cel.length < 10) return erro('#nv-erro', 'Digite o celular com DDD.');
    erro('#nv-erro'); ocupado(this, true);
    var f = this;
    estado.doc = { tipo: 'cpf', valor: cpf };
    API.preCadastrar({ nome: nome, cpf: cpf, celular: cel, nascimento: $('#nv-nasc').value || null }).then(function (r) {
      $('#cd-telefone').textContent = r.telefone;
      ir('tela-codigo');
    }).catch(function (e) { erro('#nv-erro', textoErro(e, 'Não deu para cadastrar agora. Tente de novo.')); }).then(function () { ocupado(f, false); });
  });

  $('#form-esqueci').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('#eq-email').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erro('#eq-erro', 'Digite um e-mail válido.');
    erro('#eq-erro'); ocupado(this, true);
    var f = this;
    API.esqueci(email).then(function () {
      f.hidden = true;
      $('#tela-esqueci .conta-apoio').textContent = 'Se esse e-mail tiver cadastro, o link chega em alguns minutos. Olhe também a caixa de spam.';
    }).catch(function () { erro('#eq-erro', 'Não deu para enviar agora. Tente de novo em alguns minutos.'); }).then(function () { ocupado(f, false); });
  });
  $('#form-nova-senha').addEventListener('submit', function (e) {
    e.preventDefault();
    var senha = $('#ns-senha').value;
    if (senha.length < 8) return erro('#ns-erro', 'A senha precisa ter pelo menos 8 caracteres.');
    erro('#ns-erro'); ocupado(this, true);
    var f = this;
    API.novaSenha(senha).then(function (d) {
      recado('Senha nova salva.');
      if (d) mostrarPainel(d); else ir('tela-entrar');
    }).catch(function () { erro('#ns-erro', 'Não deu para salvar. Peça um novo link.'); }).then(function () { ocupado(f, false); });
  });

  $('#btn-sair').addEventListener('click', function () { API.sair().then(function () { modoGoogle(false); ir('tela-entrar'); }); });

  // ---------- Início ----------
  $('#faixa-demo').hidden = !DEMO;
  if (DEMO) $('#faixa-demo').textContent = 'Demonstração: dados de exemplo. No primeiro acesso, use o código 123456.';
  API.sessao().then(function (s) {
    if (!s) return;
    if (RECUPERANDO) return ir('tela-nova-senha');
    return API.meusDados().then(function (d) {
      if (d) return mostrarPainel(d);
      // Entrou (com o Google) mas esse login ainda não está ligado a um cadastro da loja.
      modoGoogle(true);
      $('#btn-sair').hidden = false;
      var passe = sessionStorage.getItem(PASSE);
      sessionStorage.removeItem(PASSE);
      if (!passe) return ir('tela-primeiro');
      return API.vincular(passe, false).then(function (d2) { modoGoogle(false); mostrarPainel(d2); }).catch(function () { ir('tela-primeiro'); });
    });
  }).catch(function () {});
})();
