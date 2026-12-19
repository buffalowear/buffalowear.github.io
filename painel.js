/* Buffalo Wear · Painel da loja (consulta de cashback).
   Só abre para quem entra com uma conta Google que está na lista "equipe" do banco.
   painel.html?demo=1 mostra a tela com dados de exemplo. */
(function () {
  'use strict';

  var CONFIG = {
    supabaseUrl: 'https://nqlwugdrabcszcvstoyq.supabase.co',
    supabaseKey: 'sb_publishable_o6_bdFBAKdJl5cQm6UbQ8g_iLVHiR75',   // chave pública, pode ficar no site
    diasAviso: 15
  };
  var DEMO = /[?&]demo=1/.test(location.search);

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var dinheiro = function (v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  var dataBR = function (iso) { var p = String(iso).slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; };
  var hojeISO = function () { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  var diasAte = function (iso) { return Math.round((new Date(iso + 'T00:00:00') - new Date(hojeISO() + 'T00:00:00')) / 86400000); };
  var cpfBR = function (c) { return c ? c.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : 'sem CPF'; };
  var celBR = function (c) { return c ? c.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3') : 'sem celular'; };

  // ---------- Dados de exemplo (só na demonstração) ----------
  var EX_CLIENTE = {
    id: 'ex', nome: 'Cliente Exemplo', cpf: '00000000000', celular: '37900000000', email: '', tem_conta: true, saldo: 67.3, proximo: '2026-12-31',
    creditos: [
      { compra: '2026-12-03', valor: 173, cashback: 17.3, vence: '2027-02-28', usado: 0, limite: 25 },
      { compra: '2026-12-01', valor: 350, cashback: 35, vence: '2027-02-28', usado: 15, limite: 25 },
      { compra: '2026-11-20', valor: 300, cashback: 30, vence: '2026-12-31', usado: 0, limite: 20 }
    ],
    compras: [
      { data: '2026-12-03', valor: 188, usado: 15, numero: 2, itens: 'Polo Piquet · Marinho · M' },
      { data: '2026-12-01', valor: 350, usado: 0, numero: 1, itens: 'Tênis Democrata Jake · Caramelo · 41' }
    ]
  };
  var EX_RESUMO = { clientes: 16, com_conta: 3, saldo_total: 363.99, usado_mes: 15, gerado_mes: 363.99, ultima_venda: new Date().toISOString(), regra: { mes: '2026-12', percentual: 10, validade: '2027-02-28', limite_uso: 25 } };

  var sb = (!DEMO && window.supabase) ? window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey) : null;
  function rpc(nome, args) {
    return sb.rpc(nome, args || {}).then(function (r) { if (r.error) throw new Error(/sem acesso/.test(r.error.message) ? 'sem acesso' : /saldo insuficiente/.test(r.error.message) ? 'saldo' : 'falha'); return r.data; });
  }
  var API = DEMO ? {
    sessao: function () { return Promise.resolve({ user: { email: 'demonstracao' } }); },
    entrar: function () { return Promise.resolve(); },
    resumo: function () { return Promise.resolve(EX_RESUMO); },
    buscar: function () { return Promise.resolve([EX_CLIENTE]); },
    cliente: function () { return Promise.resolve(EX_CLIENTE); },
    atualizar: function () { return Promise.resolve(); },
    baixar: function (id, valor, motivo) {
      EX_CLIENTE.saldo = Math.round((EX_CLIENTE.saldo - valor) * 100) / 100;
      EX_CLIENTE.baixas = [{ id: 'b' + Date.now(), data: hojeISO(), valor: valor, motivo: motivo, por: 'demonstracao', cancelada: false }].concat(EX_CLIENTE.baixas || []);
      return Promise.resolve(EX_CLIENTE);
    },
    desfazer: function (id) {
      (EX_CLIENTE.baixas || []).forEach(function (b) { if (b.id === id && !b.cancelada) { b.cancelada = true; EX_CLIENTE.saldo = Math.round((EX_CLIENTE.saldo + b.valor) * 100) / 100; } });
      return Promise.resolve(EX_CLIENTE);
    },
    sair: function () { return Promise.resolve(); }
  } : {
    sessao: function () { return sb.auth.getSession().then(function (r) { return r.data.session; }); },
    entrar: function () { return sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }).then(function (r) { if (r.error) throw new Error('falha'); }); },
    resumo: function () { return rpc('painel_resumo'); },
    buscar: function (termo) { return rpc('painel_buscar', { p_termo: termo }); },
    cliente: function (id) { return rpc('painel_cliente', { p_id: id }); },
    atualizar: function () { return rpc('painel_atualizar'); },
    baixar: function (id, valor, motivo) { return rpc('painel_baixar', { p_cliente: id, p_valor: valor, p_motivo: motivo }); },
    desfazer: function (id) { return rpc('painel_cancelar_baixa', { p_id: id }); },
    sair: function () { return sb.auth.signOut(); }
  };

  var estado = { regra: null, cliente: null, pode: 0 };
  var numero = function (t) { return Number(String(t).replace(/\./g, '').replace(',', '.')); };
  function ir(id) {
    $$('main > section').forEach(function (s) { s.hidden = s.id !== id; });
    $('#btn-sair').hidden = id === 'tela-entrar';
    window.scrollTo(0, 0);
  }
  function erro(id, texto) { var e = $(id); e.textContent = texto || ''; e.hidden = !texto; }
  var relogio;
  function recado(texto) {
    var r = $('#recado'); r.textContent = texto; r.classList.add('ativo');
    clearTimeout(relogio); relogio = setTimeout(function () { r.classList.remove('ativo'); }, 3500);
  }

  function mostrarResumo(d) {
    estado.regra = d.regra;
    $('#rs-saldo').textContent = dinheiro(d.saldo_total);
    $('#rs-gerado').textContent = dinheiro(d.gerado_mes);
    $('#rs-usado').textContent = dinheiro(d.usado_mes);
    $('#rs-clientes').textContent = d.clientes + ' · ' + d.com_conta;
    $('#rs-regra').textContent = d.regra
      ? 'Regra de ' + d.regra.mes.slice(5) + '/' + d.regra.mes.slice(0, 4) + ': ' + Number(d.regra.percentual) + '% do valor pago, vale até ' + dataBR(d.regra.validade) + ', uso de até ' + Number(d.regra.limite_uso) + '% da compra.'
      : 'Nenhuma regra de cashback cadastrada.';
    $('#rs-ultima').textContent = d.ultima_venda ? 'Última atualização das vendas: ' + new Date(d.ultima_venda).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + '.' : '';
  }

  function situacao(c) {
    var resta = c.cashback - c.usado;
    if (resta <= 0.004) return { chave: 'usado', texto: 'Usado' };
    var d = diasAte(c.vence);
    if (d < 0) return { chave: 'vencido', texto: 'Vencido' };
    if (d <= CONFIG.diasAviso) return { chave: 'vencendo', texto: d === 0 ? 'Vence hoje' : 'Vence em ' + d + (d === 1 ? ' dia' : ' dias') };
    return { chave: 'disponivel', texto: 'Disponível' };
  }

  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function calcular() {
    var c = estado.cliente, alvo = $('#cl-resposta');
    var valor = numero($('#cl-valor').value);
    estado.pode = 0;
    if (!c || !valor || valor <= 0) { alvo.textContent = 'Digite o valor para ver quanto dá para usar.'; return; }
    // Cada cashback segue o limite do mês em que foi gerado (ex.: novembro 20%, dezembro 25%).
    var padrao = estado.regra ? Number(estado.regra.limite_uso) : 0, porMes = {}, grupos = [];
    (c.creditos || []).forEach(function (k) {
      var resta = Math.round((Number(k.cashback) - Number(k.usado)) * 100) / 100;
      if (resta <= 0.004 || diasAte(k.vence) < 0) return;
      var mes = String(k.compra).slice(0, 7);
      if (!porMes[mes]) { porMes[mes] = { mes: mes, limite: k.limite != null ? Number(k.limite) : padrao, saldo: 0, usa: 0 }; grupos.push(porMes[mes]); }
      porMes[mes].saldo = Math.round((porMes[mes].saldo + resta) * 100) / 100;
    });
    if (!grupos.length && Number(c.saldo) > 0) grupos.push({ mes: '', limite: padrao, saldo: Number(c.saldo), usa: 0 });
    // Do limite menor para o maior: o total nunca passa do maior limite, e cada mês nunca passa do seu.
    grupos.sort(function (a, b) { return a.limite - b.limite || (a.mes < b.mes ? -1 : 1); });
    var pode = 0;
    grupos.forEach(function (g) {
      g.teto = Math.floor(valor * g.limite) / 100;
      g.usa = Math.max(0, Math.round(Math.min(g.saldo, g.teto - pode) * 100) / 100);
      pode = Math.round((pode + g.usa) * 100) / 100;
    });
    pode = Math.min(pode, Number(c.saldo));
    estado.pode = pode;
    if (pode > 0) $('#bx-valor').value = pode.toFixed(2).replace('.', ',');
    var linhas = grupos.map(function (g) {
      return 'Cashback' + (g.mes ? ' de ' + MESES[Number(g.mes.slice(5)) - 1] : '') + ' (até ' + g.limite + '% da compra, ' + dinheiro(g.teto) + '): usa <strong>' + dinheiro(g.usa) + '</strong> de ' + dinheiro(g.saldo) + ' de saldo.';
    }).join('<br>');
    alvo.innerHTML = pode > 0
      ? 'Pode usar <strong>' + dinheiro(pode) + '</strong>. O cliente paga ' + dinheiro(valor - pode) + '.<br><span>' + linhas + '</span>'
      : 'Este cliente não tem saldo para usar agora.';
  }

  function mostrarCliente(c) {
    estado.cliente = c;
    $('#fc-nome').textContent = c.nome;
    $('#fc-dados').textContent = 'CPF ' + cpfBR(c.cpf) + ' · ' + celBR(c.celular) + (c.email ? ' · ' + c.email : '');
    $('#fc-conta').textContent = c.tem_conta ? 'Tem conta no site' : 'Ainda não entrou no site';
    $('#fc-conta').className = 'etiqueta ' + (c.tem_conta ? 'disponivel' : 'usado');
    $('#fc-saldo').textContent = dinheiro(c.saldo);
    $('#fc-vence').textContent = c.proximo ? 'Próximo vencimento: ' + dataBR(c.proximo) + '.' : 'Sem cashback a vencer.';
    $('#fc-creditos').innerHTML = c.creditos.map(function (k) {
      var s = situacao(k);
      return '<tr><td>' + dataBR(k.compra) + '</td><td>' + dinheiro(k.valor) + '</td><td>' + dinheiro(k.cashback) + '</td><td>' + dinheiro(k.usado) +
        '</td><td>' + dataBR(k.vence) + '</td><td>' + (k.limite != null ? Number(k.limite) + '% da compra' : '') + '</td><td><span class="etiqueta ' + s.chave + '">' + esc(s.texto) + '</span></td></tr>';
    }).join('') || '<tr><td colspan="7">Nenhum cashback gerado ainda.</td></tr>';
    $('#fc-compras').innerHTML = c.compras.map(function (p) {
      return '<li><span class="data">' + dataBR(p.data) + '</span><span class="itens">' + esc(p.itens) +
        (Number(p.usado) > 0 ? ' <em>(usou ' + dinheiro(p.usado) + ' de cashback)</em>' : '') + '</span><span class="valor">' + dinheiro(p.valor) + '</span></li>';
    }).join('') || '<li><span class="itens">Nenhuma compra registrada.</span></li>';
    var baixas = c.baixas || [];
    $('#fc-baixas-bloco').hidden = !baixas.length;
    $('#fc-baixas').innerHTML = baixas.map(function (b) {
      return '<li><span class="data">' + dataBR(b.data) + '</span><span class="itens">' + (b.cancelada ? '<em>Desfeita</em> · ' : '') + esc(b.motivo || 'Sem observação') + ' <em>(' + esc(b.por) + ')</em>' +
        (b.cancelada ? '' : ' <button type="button" class="link desfazer" data-baixa="' + esc(b.id) + '">Desfazer</button>') + '</span><span class="valor">' + (b.cancelada ? '<s>' + dinheiro(b.valor) + '</s>' : dinheiro(b.valor)) + '</span></li>';
    }).join('');
    $('#bx-valor').value = ''; $('#bx-motivo').value = ''; $('#bx-confirma').hidden = true; erro('#bx-erro');
    $('#cl-valor').value = ''; calcular();
    $('#ficha').hidden = false;
    $('#ficha').scrollIntoView({ block: 'start' });
  }

  function abrirPainel() {
    return API.resumo().then(function (d) { mostrarResumo(d); ir('tela-painel'); });
  }
  function iniciar() {
    API.sessao().then(function (s) {
      if (!s) return ir('tela-entrar');
      return abrirPainel().catch(function (e) {
        if (e.message !== 'sem acesso') throw e;
        $('#ng-email').textContent = s.user.email || 'uma conta sem e-mail';
        ir('tela-negado');
      });
    }).catch(function () { erro('#en-erro', 'Não deu para abrir o painel agora. Tente de novo.'); ir('tela-entrar'); });
  }

  // ---------- Eventos ----------
  $('#btn-google').addEventListener('click', function () {
    erro('#en-erro');
    API.entrar().then(function () { if (DEMO) iniciar(); }).catch(function () { erro('#en-erro', 'Não deu para entrar com o Google agora. Tente de novo.'); });
  });
  function sair() { API.sair().then(function () { $('#ficha').hidden = true; $('#bs-lista').hidden = true; ir('tela-entrar'); }); }
  $('#btn-sair').addEventListener('click', sair);
  $('#ng-sair').addEventListener('click', sair);

  $('#form-busca').addEventListener('submit', function (e) {
    e.preventDefault();
    var termo = $('#bs-termo').value.trim();
    if (termo.replace(/\D/g, '').length < 4 && termo.length < 3) return erro('#bs-erro', 'Digite pelo menos 4 números do CPF ou celular, ou 3 letras do nome.');
    erro('#bs-erro');
    API.buscar(termo).then(function (lista) {
      var ul = $('#bs-lista');
      $('#ficha').hidden = true;
      if (!lista.length) { ul.hidden = true; return erro('#bs-erro', 'Nenhum cliente encontrado. Se a compra foi agora, use "Buscar vendas novas no Bling" e tente de novo.'); }
      if (lista.length === 1) { ul.hidden = true; return API.cliente(lista[0].id).then(mostrarCliente); }
      ul.innerHTML = lista.map(function (c) {
        return '<li><button type="button" class="resultado" data-id="' + esc(c.id) + '"><span class="itens"><strong>' + esc(c.nome) + '</strong><br>CPF ' + esc(cpfBR(c.cpf)) + ' · ' + esc(celBR(c.celular)) +
          '</span><span class="valor">' + dinheiro(c.saldo) + '</span></button></li>';
      }).join('');
      ul.hidden = false;
    }).catch(function () { erro('#bs-erro', 'Não deu para buscar agora. Tente de novo.'); });
  });
  $('#bs-lista').addEventListener('click', function (e) {
    var b = e.target.closest('[data-id]');
    if (b) API.cliente(b.dataset.id).then(mostrarCliente).catch(function () { erro('#bs-erro', 'Não deu para abrir esse cliente.'); });
  });
  $('#form-calculo').addEventListener('submit', function (e) { e.preventDefault(); });
  $('#cl-valor').addEventListener('input', calcular);

  // Baixa manual: pede confirmação antes de lançar.
  $('#form-baixa').addEventListener('submit', function (e) {
    e.preventDefault();
    var c = estado.cliente, valor = Math.round(numero($('#bx-valor').value) * 100) / 100;
    $('#bx-confirma').hidden = true;
    if (!c || !valor || valor <= 0) return erro('#bx-erro', 'Digite o valor da baixa.');
    if (valor > Number(c.saldo) + 0.004) return erro('#bx-erro', 'O valor passa do saldo disponível (' + dinheiro(c.saldo) + ').');
    erro('#bx-erro');
    estado.baixa = valor;
    $('#bx-pergunta').innerHTML = 'Dar baixa de <strong>' + dinheiro(valor) + '</strong> no cashback de <strong>' + esc(c.nome) + '</strong>? O saldo fica em ' + dinheiro(Number(c.saldo) - valor) + '.';
    $('#bx-confirma').hidden = false;
  });
  $('#bx-nao').addEventListener('click', function () { $('#bx-confirma').hidden = true; });
  $('#bx-sim').addEventListener('click', function () {
    var b = this; b.disabled = true;
    API.baixar(estado.cliente.id, estado.baixa, $('#bx-motivo').value.trim()).then(function (c) {
      recado('Baixa de ' + dinheiro(estado.baixa) + ' lançada.');
      mostrarCliente(c);
      API.resumo().then(mostrarResumo);
    }).catch(function (e) {
      erro('#bx-erro', e.message === 'saldo' ? 'O valor passa do saldo disponível. Atualize a ficha e confira.' : 'Não deu para lançar a baixa agora. Tente de novo.');
      $('#bx-confirma').hidden = true;
    }).then(function () { b.disabled = false; });
  });
  $('#fc-baixas').addEventListener('click', function (e) {
    var b = e.target.closest('[data-baixa]');
    if (!b) return;
    if (b.dataset.certeza !== 'sim') { b.dataset.certeza = 'sim'; b.textContent = 'Clique de novo para desfazer'; return; }
    API.desfazer(b.dataset.baixa).then(function (c) { recado('Baixa desfeita. O saldo voltou.'); mostrarCliente(c); API.resumo().then(mostrarResumo); })
      .catch(function () { recado('Não deu para desfazer agora.'); });
  });

  $('#btn-atualizar').addEventListener('click', function () {
    var b = this; b.disabled = true; b.style.opacity = .6;
    recado('Buscando vendas no Bling. Leva uns 20 segundos.');
    API.atualizar().then(function () {
      setTimeout(function () {
        API.resumo().then(mostrarResumo);
        if (estado.cliente && !$('#ficha').hidden) API.cliente(estado.cliente.id).then(mostrarCliente);
        recado('Vendas atualizadas.');
        b.disabled = false; b.style.opacity = 1;
      }, DEMO ? 800 : 20000);
    }).catch(function () { recado('Não deu para atualizar agora.'); b.disabled = false; b.style.opacity = 1; });
  });

  // ---------- Início ----------
  $('#faixa-demo').hidden = !DEMO;
  iniciar();
})();
