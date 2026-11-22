import type { Perfil } from '@/lib/tipos';
import { ErroHttp } from './erros';
import { bancoServico, type Banco } from './supabase';

export type Sessao = { perfil: Perfil; banco: Banco };

/**
 * Identifica quem está chamando a rota pelo token de login enviado no
 * cabeçalho "Authorization: Bearer ...". Recusa quem não entrou ou está bloqueado.
 */
export async function autenticar(req: Request): Promise<Sessao> {
  const cab = req.headers.get('authorization') || '';
  const token = cab.toLowerCase().startsWith('bearer ') ? cab.slice(7).trim() : '';
  if (!token) throw new ErroHttp(401, 'Entre na sua conta para continuar.');
  const banco = bancoServico();
  const { data, error } = await banco.auth.getUser(token);
  if (error || !data?.user) throw new ErroHttp(401, 'Sua sessão expirou. Entre de novo.');
  const { data: perfil } = await banco.from('perfis').select('*').eq('id', data.user.id).maybeSingle();
  if (!perfil) throw new ErroHttp(401, 'Perfil não encontrado. Entre de novo.');
  if (perfil.bloqueado) throw new ErroHttp(403, 'Seu acesso foi bloqueado pelo administrador.');
  return { perfil: perfil as Perfil, banco };
}

/** Igual a autenticar, mas só deixa passar o administrador. */
export async function autenticarAdmin(req: Request): Promise<Sessao> {
  const sessao = await autenticar(req);
  if (sessao.perfil.papel !== 'admin') throw new ErroHttp(403, 'Área restrita ao administrador.');
  return sessao;
}
