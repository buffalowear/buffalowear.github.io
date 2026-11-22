'use client';
import { supa } from './supabase';

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string) { super(mensagem); }
}

async function cabecalhos(json: boolean): Promise<HeadersInit> {
  const { data } = await supa().auth.getSession();
  const h: Record<string, string> = {};
  if (data.session) h.Authorization = `Bearer ${data.session.access_token}`;
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

const semRede = () => new ErroApi(0, 'Sem internet. Esta função precisa de conexão.');

/** Chama uma rota do servidor que responde em JSON. */
export async function chamar<T = unknown>(caminho: string, opcoes: { metodo?: string; corpo?: unknown; form?: FormData } = {}): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw semRede();
  let r: Response;
  try {
    r = await fetch(caminho, {
      method: opcoes.metodo || (opcoes.corpo || opcoes.form ? 'POST' : 'GET'),
      headers: await cabecalhos(!!opcoes.corpo),
      body: opcoes.form ?? (opcoes.corpo ? JSON.stringify(opcoes.corpo) : undefined),
    });
  } catch { throw semRede(); }
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErroApi(r.status, dados?.erro || 'Não foi possível concluir. Tente de novo.');
  return dados as T;
}

/**
 * Chama uma rota que responde em fluxo de texto. "aoTexto" recebe o texto
 * acumulado a cada pedaço, para mostrar a escrita ao vivo.
 */
export async function chamarFluxo(caminho: string, corpo: unknown, aoTexto?: (acumulado: string) => void, sinal?: AbortSignal): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw semRede();
  let r: Response;
  try {
    r = await fetch(caminho, { method: 'POST', headers: await cabecalhos(true), body: JSON.stringify(corpo), signal: sinal });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new ErroApi(499, 'Geração cancelada.');
    throw semRede();
  }
  if (!r.ok || !r.body) {
    const dados = await r.json().catch(() => ({}));
    throw new ErroApi(r.status, dados?.erro || 'Não foi possível concluir. Tente de novo.');
  }
  const leitor = r.body.getReader();
  const dec = new TextDecoder();
  let total = '';
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += dec.decode(value, { stream: true });
      aoTexto?.(total);
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new ErroApi(499, 'Geração cancelada.');
    throw new ErroApi(0, 'A conexão caiu durante a geração. Tente de novo.');
  }
  const erro = total.match(/\n@@ERRO (.*)\n?$/);
  if (erro) throw new ErroApi(502, erro[1].trim());
  return total;
}
