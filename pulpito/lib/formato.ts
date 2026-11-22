// Formato em que a IA devolve a mensagem: seções marcadas por linhas "@@NOME".
// Funciona com texto parcial, por isso serve para mostrar a mensagem
// enquanto ela ainda está sendo escrita.
import { conteudoVazio, type Conteudo } from './tipos';

export type MensagemLida = { titulo: string; conteudo: Conteudo };

const SIMPLES: Record<string, keyof Conteudo> = {
  LEITURA: 'leitura', RELATO: 'relato', TEMA: 'tema', INTRODUCAO: 'intro', APLICACAO: 'aplicacao',
  PROFETICA: 'profetica', CONCLUSAO: 'conclusao', TOPICOS: 'topicos', RESUMIDA: 'resumida',
};

const limparLinhas = (t: string) =>
  t.split(/\n+/).map((s) => s.replace(/^\s*[-•*–]\s*/, '').trim()).filter(Boolean).join('\n');

export function lerMensagem(bruto: string): MensagemLida {
  const conteudo = conteudoVazio();
  let titulo = '';
  const texto = String(bruto || '').replace(/\r/g, '');
  // divide nas linhas que começam por @@
  const partes = texto.split(/^@@/m).slice(1);
  for (const parte of partes) {
    const quebra = parte.indexOf('\n');
    const cabecalho = (quebra < 0 ? parte : parte.slice(0, quebra)).trim();
    const corpo = (quebra < 0 ? '' : parte.slice(quebra + 1)).trim();
    const [nomeBruto, ...resto] = cabecalho.split(/\s+/);
    const nome = nomeBruto.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
    const extra = resto.join(' ').trim();
    if (nome === 'TITULO') titulo = (extra || corpo).split('\n')[0].trim();
    else if (nome === 'PONTO') conteudo.pontos.push({ titulo: extra, texto: corpo });
    else if (nome === 'NOTAS') { if (extra) conteudo.notas[extra.toLowerCase()] = limparLinhas(corpo); }
    else if (nome === 'TOPICOS') conteudo.topicos = limparLinhas(corpo);
    else if (SIMPLES[nome]) (conteudo[SIMPLES[nome]] as string) = corpo;
  }
  return { titulo, conteudo };
}

/** Texto corrido de uma mensagem (para copiar, compartilhar e buscar). */
export function mensagemEmTexto(m: { titulo: string; passagem: string; conteudo: Conteudo }, partes: ('topicos' | 'resumida' | 'completa')[]): string {
  const c = m.conteudo;
  const out: string[] = [m.titulo || 'Mensagem', m.passagem].filter(Boolean);
  if (partes.includes('topicos') && c.topicos) out.push('', 'TÓPICOS', ...c.topicos.split('\n').map((t) => '• ' + t));
  if (partes.includes('resumida') && c.resumida) out.push('', 'MENSAGEM RESUMIDA', c.resumida);
  if (partes.includes('completa')) {
    if (c.leitura) out.push('', 'LEITURA BÍBLICA', c.leitura);
    if (c.incluirRelato && c.relato) out.push('', 'RELATO', c.relato);
    if (c.tema) out.push('', 'TEMA', c.tema);
    if (c.intro) out.push('', 'INTRODUÇÃO', c.intro);
    c.pontos.forEach((p, i) => out.push('', `${i + 1}. ${p.titulo}`, p.texto));
    if (c.aplicacao) out.push('', 'APLICAÇÃO', c.aplicacao);
    if (c.profetica) out.push('', 'APLICAÇÃO PROFÉTICA', c.profetica);
    if (c.conclusao) out.push('', 'CONCLUSÃO', c.conclusao);
  }
  return out.join('\n');
}
