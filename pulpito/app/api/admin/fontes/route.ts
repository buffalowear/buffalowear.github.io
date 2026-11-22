// Lista de fontes de estudo, editável só pelo administrador.
import { FONTES_PADRAO } from '@/prompts/padroes';
import { ErroHttp, lerJson, rota, texto } from '@/lib/servidor/erros';
import { autenticarAdmin } from '@/lib/servidor/sessao';

export const GET = rota(async (req) => {
  const { banco } = await autenticarAdmin(req);
  const { data } = await banco.from('fontes').select('*').order('ordem');
  if (data && data.length) return Response.json({ fontes: data });
  // primeira vez: grava a lista padrão
  await banco.from('fontes').upsert(FONTES_PADRAO);
  return Response.json({ fontes: FONTES_PADRAO });
});

export const PUT = rota(async (req) => {
  const { banco } = await autenticarAdmin(req);
  const corpo = await lerJson(req);
  const chave = texto(corpo.chave, 40).toLowerCase().replace(/[^a-z0-9-]/g, '');
  const curto = texto(corpo.curto, 30).replace(/[\[\]]/g, '');
  const nome = texto(corpo.nome, 120);
  if (!chave || !curto || !nome) throw new ErroHttp(400, 'Preencha chave, nome curto e nome completo.');
  const cor = /^#[0-9a-fA-F]{6}$/.test(String(corpo.cor)) ? String(corpo.cor) : '#4a1626';
  const linha = { chave, curto, nome, cor, linha: texto(corpo.linha, 1500), guia: texto(corpo.guia, 1500), ordem: Math.round(Number(corpo.ordem)) || 99, ativa: corpo.ativa !== false };
  const { error } = await banco.from('fontes').upsert(linha);
  if (error) throw new ErroHttp(500, 'Não foi possível salvar a fonte.');
  return Response.json({ fonte: linha });
});

export const DELETE = rota(async (req) => {
  const { banco } = await autenticarAdmin(req);
  const chave = new URL(req.url).searchParams.get('chave') || '';
  if (!chave) throw new ErroHttp(400, 'Informe a fonte.');
  await banco.from('fontes').delete().eq('chave', chave);
  return Response.json({ ok: true });
});
