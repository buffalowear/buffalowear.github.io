// Acervo de apostilas da ICM: extrair texto, dividir em trechos, indexar e buscar.
// Só o servidor usa — os usuários comuns nunca veem o acervo.
import { lerRef, refsCitadas } from '@/lib/biblia';
import { ErroHttp } from './erros';
import type { Banco } from './supabase';

export type Trecho = { apostila: string; titulo: string; texto: string };
export type TrechoNovo = { titulo: string; texto: string; refs: string[] };

/** Extrai o texto de um PDF, DOCX ou TXT. */
export async function extrairTexto(nome: string, dados: Uint8Array): Promise<string> {
  const ext = nome.toLowerCase().split('.').pop();
  if (ext === 'pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(dados));
    const { text } = await extractText(pdf, { mergePages: false });
    return (text as string[]).join('\n\n');
  }
  if (ext === 'docx') {
    const mammoth = await import('mammoth');
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(dados) });
    return value;
  }
  if (ext === 'txt' || ext === 'md') return new TextDecoder('utf-8').decode(dados);
  throw new ErroHttp(400, 'Formato não aceito. Envie PDF, DOCX ou TXT.');
}

const pareceTitulo = (linha: string) =>
  linha.length >= 3 && linha.length <= 90 && !/[.;,:]$/.test(linha) &&
  (linha === linha.toUpperCase() || /^(\d+[.)-]|[IVX]+[.)-]|cap[ií]tulo|li[cç][aã]o|mensagem|estudo|tema)\s/i.test(linha));

/** Divide o texto em trechos de cerca de 1.200 letras, respeitando parágrafos e títulos. */
export function dividirTrechos(textoBruto: string, alvo = 1200): TrechoNovo[] {
  const paragrafos = textoBruto.replace(/\r/g, '').split(/\n\s*\n|\n(?=[A-ZÀ-Ý0-9])/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const trechos: TrechoNovo[] = [];
  let titulo = '';
  let atual = '';
  let tituloAtual = '';
  const fechar = () => {
    const t = atual.trim();
    if (t.length >= 80) trechos.push({ titulo: tituloAtual, texto: t, refs: refsCitadas(tituloAtual + ' ' + t) });
    atual = '';
  };
  // parágrafos muito longos (comuns em PDF) são quebrados em frases
  const partes: string[] = [];
  for (const p of paragrafos) {
    if (p.length <= alvo * 1.4) { partes.push(p); continue; }
    let pedaco = '';
    for (const frase of p.split(/(?<=[.!?…])\s+/)) {
      if (pedaco && pedaco.length + frase.length > alvo) { partes.push(pedaco); pedaco = ''; }
      pedaco += (pedaco ? ' ' : '') + frase;
    }
    if (pedaco) partes.push(pedaco);
  }
  for (const p of partes) {
    if (pareceTitulo(p)) {
      fechar();
      titulo = p;
      continue;
    }
    if (!atual) tituloAtual = titulo;
    if (atual.length + p.length > alvo * 1.4 && atual.length >= alvo * 0.5) {
      fechar();
      tituloAtual = titulo;
    }
    atual += (atual ? '\n' : '') + p;
    if (atual.length >= alvo) fechar();
  }
  fechar();
  return trechos;
}

/** Grava uma apostila e seus trechos. Devolve a quantidade de trechos. */
export async function indexarApostila(banco: Banco, nome: string, texto: string): Promise<{ id: string; trechos: number }> {
  const trechos = dividirTrechos(texto);
  if (!trechos.length) throw new ErroHttp(400, 'Não foi possível ler texto neste arquivo (ele pode ser uma imagem escaneada).');
  const { data, error } = await banco.from('apostilas').insert({ nome, trechos: trechos.length }).select('id').single();
  if (error || !data) throw new ErroHttp(500, 'Não foi possível gravar a apostila.');
  for (let i = 0; i < trechos.length; i += 200) {
    const lote = trechos.slice(i, i + 200).map((t) => ({ apostila_id: data.id, ...t }));
    const r = await banco.from('apostila_trechos').insert(lote);
    if (r.error) {
      await banco.from('apostilas').delete().eq('id', data.id);
      throw new ErroHttp(500, 'Não foi possível gravar os trechos da apostila.');
    }
  }
  return { id: data.id as string, trechos: trechos.length };
}

const VAZIAS = new Set('para como mais mas que uma com por dos das nos nas seu sua seus suas ele ela eles elas isso esta este essa esse aquele aquela sobre entre quando onde porque muito tambem também ser estar ter foi era são sao tem não nao sim aos pela pelo pelas pelos mensagem culto igreja texto biblia bíblia deus senhor jesus'.split(' '));

/** Monta a consulta de palavras-chave: até 12 palavras ligadas por "ou". */
export function termosDeBusca(texto: string): string {
  const vistos = new Set<string>();
  for (const p of texto.toLowerCase().split(/[^a-zà-ÿ]+/)) {
    if (p.length >= 4 && !VAZIAS.has(p)) vistos.add(p);
    if (vistos.size >= 12) break;
  }
  return [...vistos].join(' | ');
}

/** Recupera os trechos mais relevantes para uma passagem e/ou um texto livre. */
export async function buscarTrechos(banco: Banco, d: { passagem?: string; textoLivre?: string; max?: number; limiteLetras?: number }): Promise<Trecho[]> {
  const ref = d.passagem ? lerRef(d.passagem) : null;
  const refs = ref ? [`${ref.l}:${ref.c + 1}`] : [];
  const consulta = termosDeBusca(d.textoLivre || '');
  if (!refs.length && !consulta) return [];
  const { data, error } = await banco.rpc('buscar_trechos', { consulta, refs_alvo: refs, limite: d.max ?? 5 });
  if (error || !data) return []; // sem acervo ou erro: a geração continua sem ele
  const out: Trecho[] = [];
  let letras = 0;
  for (const t of data as { apostila: string; titulo: string; texto: string }[]) {
    if (letras + t.texto.length > (d.limiteLetras ?? 8000)) break;
    letras += t.texto.length;
    out.push({ apostila: t.apostila, titulo: t.titulo, texto: t.texto });
  }
  return out;
}
