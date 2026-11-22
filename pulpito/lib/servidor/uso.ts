import type { Perfil } from '@/lib/tipos';
import type { Config } from './config';
import { ErroHttp } from './erros';
import type { Banco } from './supabase';

export type TipoUso = 'mensagem' | 'sugestoes' | 'comentario' | 'encontrar';
const CONSULTAS: TipoUso[] = ['sugestoes', 'comentario', 'encontrar'];

/** Início do dia de hoje no horário de Brasília, em UTC. */
export function inicioDoDia(agora = new Date()): string {
  const brasilia = new Date(agora.getTime() - 3 * 3600 * 1000);
  brasilia.setUTCHours(0, 0, 0, 0);
  return new Date(brasilia.getTime() + 3 * 3600 * 1000).toISOString();
}

export async function usoDeHoje(banco: Banco, usuarioId: string): Promise<{ mensagens: number; consultas: number }> {
  const desde = inicioDoDia();
  const conta = async (tipos: string[]) => {
    const { count } = await banco.from('uso_ia').select('id', { count: 'exact', head: true })
      .eq('usuario_id', usuarioId).gte('criado_em', desde).in('tipo', tipos);
    return count || 0;
  };
  const [mensagens, consultas] = await Promise.all([conta(['mensagem']), conta(CONSULTAS)]);
  return { mensagens, consultas };
}

/**
 * Confere o limite diário e já reserva uma vaga (grava a linha de uso).
 * Devolve o id da linha, para depois anotar os tokens ou devolver a vaga.
 * O administrador não tem limite.
 */
export async function reservarUso(banco: Banco, perfil: Perfil, tipo: TipoUso, cfg: Config): Promise<number> {
  if (perfil.papel !== 'admin') {
    const uso = await usoDeHoje(banco, perfil.id);
    if (tipo === 'mensagem' && uso.mensagens >= cfg.limite_mensagens_dia)
      throw new ErroHttp(429, `Você já gerou ${cfg.limite_mensagens_dia} mensagens hoje, que é o limite diário. Tente de novo amanhã.`);
    if (tipo !== 'mensagem' && uso.consultas >= cfg.limite_consultas_dia)
      throw new ErroHttp(429, `Você atingiu o limite de ${cfg.limite_consultas_dia} consultas ao assistente por hoje. Tente de novo amanhã.`);
  }
  const { data, error } = await banco.from('uso_ia').insert({ usuario_id: perfil.id, tipo }).select('id').single();
  if (error || !data) throw new ErroHttp(500, 'Não foi possível registrar o uso.');
  return data.id as number;
}

export async function concluirUso(banco: Banco, id: number, r: { modelo: string; entrada: number; saida: number }): Promise<void> {
  await banco.from('uso_ia').update({ modelo: r.modelo, tokens_entrada: r.entrada, tokens_saida: r.saida }).eq('id', id);
}

/** Devolve a vaga quando a geração falhou (o usuário não é cobrado no limite). */
export async function cancelarUso(banco: Banco, id: number): Promise<void> {
  await banco.from('uso_ia').delete().eq('id', id);
}
