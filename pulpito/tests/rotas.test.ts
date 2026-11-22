// Testes das rotas do servidor: geração, limites de uso e permissões de administrador.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BancoFalso } from './bancoFalso';

let banco = new BancoFalso();
vi.mock('@/lib/servidor/supabase', () => ({ bancoServico: () => banco }));

import { POST as gerarMensagem } from '@/app/api/gerar/mensagem/route';
import { POST as sugerir } from '@/app/api/gerar/sugestoes/route';
import { POST as comentar } from '@/app/api/biblia/comentario/route';
import { POST as encontrar } from '@/app/api/biblia/encontrar/route';
import { GET as uso } from '@/app/api/uso/route';
import * as rotaConfig from '@/app/api/admin/config/route';
import * as rotaFontes from '@/app/api/admin/fontes/route';
import * as rotaUsuarios from '@/app/api/admin/usuarios/route';
import * as rotaApostilas from '@/app/api/admin/apostilas/route';
import { DOUTRINA_PADRAO } from '@/prompts/padroes';

const pedido = (caminho: string, o: { quem?: string; corpo?: unknown; metodo?: string } = {}) =>
  new Request('http://teste' + caminho, {
    method: o.metodo || (o.corpo ? 'POST' : 'GET'),
    headers: { ...(o.quem ? { Authorization: 'Bearer token-' + o.quem } : {}), 'Content-Type': 'application/json' },
    body: o.corpo ? JSON.stringify(o.corpo) : undefined,
  });
const ctx = {} as never;

beforeEach(() => {
  process.env.IA_SIMULADA = '1';
  banco = new BancoFalso();
  banco.usuario('ana');
  banco.usuario('chefe', { papel: 'admin' });
  banco.usuario('barrado', { bloqueado: true });
});

describe('gerar mensagem', () => {
  it('recusa quem não entrou', async () => {
    const r = await gerarMensagem(pedido('/api/gerar/mensagem', { corpo: { passagem: 'João 3:16' } }), ctx);
    expect(r.status).toBe(401);
  });

  it('recusa token inválido e usuário bloqueado', async () => {
    expect((await gerarMensagem(pedido('/x', { quem: 'ninguem', corpo: { passagem: 'João 3:16' } }), ctx)).status).toBe(401);
    expect((await gerarMensagem(pedido('/x', { quem: 'barrado', corpo: { passagem: 'João 3:16' } }), ctx)).status).toBe(403);
  });

  it('exige uma passagem que exista na Bíblia', async () => {
    expect((await gerarMensagem(pedido('/x', { quem: 'ana', corpo: {} }), ctx)).status).toBe(400);
    expect((await gerarMensagem(pedido('/x', { quem: 'ana', corpo: { passagem: 'Hezequias 3' } }), ctx)).status).toBe(400);
    expect((await gerarMensagem(pedido('/x', { quem: 'ana', corpo: { passagem: 'João 99:1' } }), ctx)).status).toBe(400);
    expect(banco.tabelas.uso_ia).toHaveLength(0);
  });

  it('gera a mensagem com a leitura tirada da Bíblia do app e registra o uso', async () => {
    const r = await gerarMensagem(pedido('/x', { quem: 'ana', corpo: { passagem: 'jo 3.16-17', orientacoes: { dons: 'consolo' } } }), ctx);
    expect(r.status).toBe(200);
    const texto = await r.text();
    expect(texto).toContain('@@PASSAGEM João 3:16-17');
    expect(texto).toContain('16 Porque Deus amou ao mundo de tal maneira');
    expect(texto).toContain('@@TITULO');
    expect(texto).toContain('@@RESUMIDA');
    // o prompt (linha doutrinária etc.) nunca volta para o navegador
    expect(texto).not.toContain(DOUTRINA_PADRAO.slice(0, 40));
    expect(banco.tabelas.uso_ia).toHaveLength(1);
    expect(banco.tabelas.uso_ia[0]).toMatchObject({ usuario_id: 'ana', tipo: 'mensagem', modelo: 'simulada' });
    expect(banco.tabelas.uso_ia[0].tokens_saida).toBeGreaterThan(0);
    // o acervo de apostilas é consultado na geração de mensagens
    expect(banco.rpcs.some((x) => x.nome === 'buscar_trechos' && x.args.refs_alvo[0] === '42:3')).toBe(true);
  });

  it('aplica o limite diário por usuário, mas não ao administrador', async () => {
    banco.tabelas.config.push({ chave: 'limite_mensagens_dia', valor: 2 });
    const gerar = (quem: string) => gerarMensagem(pedido('/x', { quem, corpo: { passagem: 'Salmos 23' } }), ctx).then(async (r) => { await r.text(); return r.status; });
    expect(await gerar('ana')).toBe(200);
    expect(await gerar('ana')).toBe(200);
    expect(await gerar('ana')).toBe(429);
    expect(await gerar('chefe')).toBe(200);
    expect(await gerar('chefe')).toBe(200);
    expect(await gerar('chefe')).toBe(200);
    const r = await uso(pedido('/api/uso', { quem: 'ana' }), ctx);
    expect(await r.json()).toMatchObject({ mensagens: 2, limiteMensagens: 2, semLimite: false });
  });

  it('não cobra do limite quando a IA não está configurada', async () => {
    process.env.IA_SIMULADA = '';
    const antes = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    const r = await gerarMensagem(pedido('/x', { quem: 'ana', corpo: { passagem: 'Salmos 23' } }), ctx);
    const texto = await r.text();
    expect(texto).toContain('@@ERRO');
    expect(banco.tabelas.uso_ia).toHaveLength(0);
    if (antes) process.env.ANTHROPIC_API_KEY = antes;
  });
});

describe('consultas ao assistente', () => {
  it('sugere 10 passagens válidas a partir do contexto', async () => {
    const r = await sugerir(pedido('/x', { quem: 'ana', corpo: { contexto: 'culto de jovens sobre perseverança na oração' } }), ctx);
    expect(r.status).toBe(200);
    const { passagens } = await r.json();
    expect(passagens).toHaveLength(10);
    expect(passagens[0]).toMatchObject({ ref: 'Salmos 23:1-6' });
    const r2 = await sugerir(pedido('/x', { quem: 'ana', corpo: { contexto: 'culto de jovens sobre perseverança', evitar: ['Salmos 23:1-6'] } }), ctx);
    expect((await r2.json()).passagens.some((p: { ref: string }) => p.ref === 'Salmos 23:1-6')).toBe(false);
  });

  it('comentário: gera uma vez, guarda em cache e não usa as apostilas', async () => {
    const corpo = { livro: 42, capitulo: 2, versiculo: 16, modo: 'resumido' };
    const r1 = await comentar(pedido('/x', { quem: 'ana', corpo }), ctx);
    expect(r1.status).toBe(200);
    expect(await r1.text()).toContain('[Holman]');
    expect(banco.tabelas.comentarios_cache).toHaveLength(1);
    expect(banco.tabelas.uso_ia).toHaveLength(1);
    // outro usuário recebe do cache, sem novo gasto
    const r2 = await comentar(pedido('/x', { quem: 'chefe', corpo }), ctx);
    expect(r2.headers.get('X-Pulpito-Cache')).toBe('1');
    expect(banco.tabelas.uso_ia).toHaveLength(1);
    expect(banco.rpcs).toHaveLength(0);
  });

  it('comentário: valida versículo e modo', async () => {
    expect((await comentar(pedido('/x', { quem: 'ana', corpo: { livro: 42, capitulo: 2, versiculo: 999, modo: 'resumido' } }), ctx)).status).toBe(400);
    expect((await comentar(pedido('/x', { quem: 'ana', corpo: { livro: 42, capitulo: 2, versiculo: 1, modo: 'apostila' } }), ctx)).status).toBe(400);
    expect((await comentar(pedido('/x', { corpo: { livro: 42, capitulo: 2, versiculo: 1, modo: 'resumido' } }), ctx)).status).toBe(401);
  });

  it('aplica o limite diário de consultas', async () => {
    banco.tabelas.config.push({ chave: 'limite_consultas_dia', valor: 1 });
    expect((await encontrar(pedido('/x', { quem: 'ana', corpo: { descricao: 'o profeta na caverna' } }), ctx)).status).toBe(200);
    expect((await encontrar(pedido('/x', { quem: 'ana', corpo: { descricao: 'o profeta na caverna' } }), ctx)).status).toBe(429);
  });
});

describe('permissões de administrador', () => {
  const rotasAdmin: [string, (r: Request, c: never) => Promise<Response>, { corpo?: unknown; metodo?: string }][] = [
    ['GET config', rotaConfig.GET, {}],
    ['PUT config', rotaConfig.PUT, { metodo: 'PUT', corpo: { doutrina: 'outra doutrina' } }],
    ['GET fontes', rotaFontes.GET, {}],
    ['PUT fontes', rotaFontes.PUT, { metodo: 'PUT', corpo: { chave: 'x', curto: 'X', nome: 'X' } }],
    ['DELETE fontes', rotaFontes.DELETE, { metodo: 'DELETE' }],
    ['GET usuarios', rotaUsuarios.GET, {}],
    ['PATCH usuarios', rotaUsuarios.PATCH, { metodo: 'PATCH', corpo: { id: 'chefe', bloqueado: true } }],
    ['GET apostilas', rotaApostilas.GET, {}],
    ['POST apostilas', rotaApostilas.POST, { metodo: 'POST', corpo: {} }],
    ['DELETE apostilas', rotaApostilas.DELETE, { metodo: 'DELETE' }],
  ];

  it.each(rotasAdmin)('%s: recusa usuário comum (403) e visitante (401)', async (_nome, rota, o) => {
    expect((await rota(pedido('/api/admin/x?chave=holman&id=1', { ...o, quem: 'ana' }), ctx)).status).toBe(403);
    expect((await rota(pedido('/api/admin/x?chave=holman&id=1', o), ctx)).status).toBe(401);
  });

  it('usuário comum não altera a linha doutrinária nem bloqueia o administrador', async () => {
    await rotaConfig.PUT(pedido('/x', { quem: 'ana', metodo: 'PUT', corpo: { doutrina: 'invasão' } }), ctx);
    await rotaUsuarios.PATCH(pedido('/x', { quem: 'ana', metodo: 'PATCH', corpo: { id: 'chefe', bloqueado: true } }), ctx);
    expect(banco.tabelas.config).toHaveLength(0);
    expect(banco.tabelas.perfis.find((p) => p.id === 'chefe')?.bloqueado).toBe(false);
  });

  it('administrador lê e altera as configurações, com validação', async () => {
    const r = await rotaConfig.GET(pedido('/x', { quem: 'chefe' }), ctx);
    expect(r.status).toBe(200);
    expect((await r.json()).config.doutrina).toBe(DOUTRINA_PADRAO);
    const r2 = await rotaConfig.PUT(pedido('/x', { quem: 'chefe', metodo: 'PUT', corpo: { doutrina: 'Nova linha', limite_mensagens_dia: 99999, modelo_mensagem: 'modelo-inventado', papel: 'admin' } }), ctx);
    const { config } = await r2.json();
    expect(config.doutrina).toBe('Nova linha');
    expect(config.limite_mensagens_dia).toBe(1000);            // teto
    expect(config.modelo_mensagem).toBe('claude-opus-5-5');     // modelo inválido é ignorado
    expect(banco.tabelas.config.map((c) => c.chave).sort()).toEqual(['doutrina', 'limite_mensagens_dia']);
  });

  it('administrador bloqueia e libera usuários, mas não a si mesmo', async () => {
    expect((await rotaUsuarios.PATCH(pedido('/x', { quem: 'chefe', metodo: 'PATCH', corpo: { id: 'ana', bloqueado: true } }), ctx)).status).toBe(200);
    expect(banco.tabelas.perfis.find((p) => p.id === 'ana')?.bloqueado).toBe(true);
    expect((await gerarMensagem(pedido('/x', { quem: 'ana', corpo: { passagem: 'João 3:16' } }), ctx)).status).toBe(403);
    expect((await rotaUsuarios.PATCH(pedido('/x', { quem: 'chefe', metodo: 'PATCH', corpo: { id: 'chefe', bloqueado: true } }), ctx)).status).toBe(400);
    const lista = await (await rotaUsuarios.GET(pedido('/x', { quem: 'chefe' }), ctx)).json();
    expect(lista.usuarios).toHaveLength(3);
  });

  it('administrador envia uma apostila e ela é dividida em trechos', async () => {
    const form = new FormData();
    const texto = 'JESUS, O ALTAR\n\n' + 'O altar era o lugar do sacrifício no tabernáculo, conforme Êxodo 27:1. '.repeat(40) + '\n\nA CANDEIA\n\n' + 'A candeia fala da vida espiritual do servo, como em Mateus 25:1-13. '.repeat(40);
    form.append('arquivo', new File([texto], 'apostila-exemplo.txt', { type: 'text/plain' }));
    const r = await rotaApostilas.POST(new Request('http://teste/x', { method: 'POST', headers: { Authorization: 'Bearer token-chefe' }, body: form }), ctx);
    expect(r.status).toBe(200);
    expect(banco.tabelas.apostilas).toHaveLength(1);
    const trechos = banco.tabelas.apostila_trechos;
    expect(trechos.length).toBeGreaterThanOrEqual(4);
    expect(trechos[0]).toMatchObject({ titulo: 'JESUS, O ALTAR' });
    expect(trechos[0].refs).toContain('1:27');
    expect(trechos[trechos.length - 1].refs).toContain('39:25');
  });
});
