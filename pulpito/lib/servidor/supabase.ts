import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ErroHttp } from './erros';

export type Banco = SupabaseClient;

let cliente: Banco | null = null;

/**
 * Cliente do Supabase com a chave de serviço. Ignora as regras de acesso (RLS),
 * por isso NUNCA pode ser usado no navegador — só nas rotas do servidor.
 */
export function bancoServico(): Banco {
  if (cliente) return cliente;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new ErroHttp(503, 'Servidor sem configuração do Supabase (variáveis de ambiente).');
  cliente = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  return cliente;
}
