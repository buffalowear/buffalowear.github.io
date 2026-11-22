import type { Fonte } from '@/lib/tipos';
import { DOUTRINA_PADRAO, ESTILO_PADRAO, FONTES_PADRAO, SIMBOLOGIA_PADRAO } from '@/prompts/padroes';
import type { Banco } from './supabase';

export const MODELOS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'] as const;

export type Config = {
  doutrina: string;
  estilo: string;
  simbologia: string;
  instrucoes_mensagem: string;    // instruções extras do admin para a mensagem
  instrucoes_comentario: string;  // instruções extras do admin para os comentários
  limite_mensagens_dia: number;   // mensagens completas por usuário por dia
  limite_consultas_dia: number;   // comentários, sugestões e buscas por usuário por dia
  modelo_mensagem: string;
  modelo_consulta: string;
};

export const CONFIG_PADRAO: Config = {
  doutrina: DOUTRINA_PADRAO,
  estilo: ESTILO_PADRAO,
  simbologia: SIMBOLOGIA_PADRAO,
  instrucoes_mensagem: '',
  instrucoes_comentario: '',
  limite_mensagens_dia: 5,
  limite_consultas_dia: 40,
  modelo_mensagem: 'claude-opus-5-5',
  modelo_consulta: 'claude-opus-5-5',
};

const TEXTOS = ['doutrina', 'estilo', 'simbologia', 'instrucoes_mensagem', 'instrucoes_comentario'] as const;
const NUMEROS = ['limite_mensagens_dia', 'limite_consultas_dia'] as const;
const MODELO = ['modelo_mensagem', 'modelo_consulta'] as const;

/** Confere e limpa o que o admin enviou; devolve só as chaves válidas. */
export function validarConfig(entrada: Record<string, unknown>): Partial<Config> {
  const out: Partial<Config> = {};
  for (const k of TEXTOS) if (typeof entrada[k] === 'string') out[k] = (entrada[k] as string).trim().slice(0, 30000);
  for (const k of NUMEROS) {
    const n = Number(entrada[k]);
    if (entrada[k] !== undefined && Number.isFinite(n)) out[k] = Math.max(0, Math.min(1000, Math.round(n)));
  }
  for (const k of MODELO) if ((MODELOS as readonly string[]).includes(entrada[k] as string)) out[k] = entrada[k] as string;
  return out;
}

export async function carregarConfig(banco: Banco): Promise<Config> {
  const { data } = await banco.from('config').select('chave, valor');
  const salvo: Record<string, unknown> = {};
  for (const linha of data || []) salvo[linha.chave] = linha.valor;
  const validado = validarConfig(salvo);
  const cfg = { ...CONFIG_PADRAO, ...validado };
  // texto vazio nos três blocos principais = usar o padrão
  for (const k of ['doutrina', 'estilo', 'simbologia'] as const) if (!cfg[k].trim()) cfg[k] = CONFIG_PADRAO[k];
  return cfg;
}

export async function salvarConfig(banco: Banco, mudancas: Partial<Config>): Promise<void> {
  const linhas = Object.entries(mudancas).map(([chave, valor]) => ({ chave, valor, atualizado_em: new Date().toISOString() }));
  if (!linhas.length) return;
  const { error } = await banco.from('config').upsert(linhas);
  if (error) throw error;
}

export async function carregarFontes(banco: Banco): Promise<Fonte[]> {
  const { data } = await banco.from('fontes').select('*').eq('ativa', true).order('ordem');
  return data && data.length ? (data as Fonte[]) : FONTES_PADRAO;
}
