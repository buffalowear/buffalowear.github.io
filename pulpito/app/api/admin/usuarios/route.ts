// Lista de usuários (com uso de hoje) e bloqueio/liberação. Só administrador.
import { ErroHttp, lerJson, rota } from '@/lib/servidor/erros';
import { autenticarAdmin } from '@/lib/servidor/sessao';
import { inicioDoDia } from '@/lib/servidor/uso';

export const GET = rota(async (req) => {
  const { banco } = await autenticarAdmin(req);
  const [{ data: perfis }, { data: uso }] = await Promise.all([
    banco.from('perfis').select('id, email, nome, cargo, igreja, cidade, papel, bloqueado, criado_em').order('criado_em', { ascending: false }).limit(1000),
    banco.from('uso_ia').select('usuario_id, tipo, tokens_entrada, tokens_saida').gte('criado_em', inicioDoDia()).limit(10000),
  ]);
  const hoje: Record<string, { mensagens: number; consultas: number; tokens: number }> = {};
  for (const u of uso || []) {
    const h = (hoje[u.usuario_id] ??= { mensagens: 0, consultas: 0, tokens: 0 });
    if (u.tipo === 'mensagem') h.mensagens++; else h.consultas++;
    h.tokens += (u.tokens_entrada || 0) + (u.tokens_saida || 0);
  }
  return Response.json({ usuarios: (perfis || []).map((p) => ({ ...p, hoje: hoje[p.id] || { mensagens: 0, consultas: 0, tokens: 0 } })) });
});

export const PATCH = rota(async (req) => {
  const { banco, perfil } = await autenticarAdmin(req);
  const corpo = await lerJson(req);
  const id = String(corpo.id || '');
  if (!id || typeof corpo.bloqueado !== 'boolean') throw new ErroHttp(400, 'Pedido inválido.');
  if (id === perfil.id) throw new ErroHttp(400, 'Você não pode bloquear a si mesmo.');
  const { error } = await banco.from('perfis').update({ bloqueado: corpo.bloqueado }).eq('id', id);
  if (error) throw new ErroHttp(500, 'Não foi possível alterar o usuário.');
  return Response.json({ ok: true });
});
