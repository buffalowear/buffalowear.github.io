'use client';
// Gera o PDF da mensagem (texto justificado) e abre o menu de compartilhar do celular.
import type { Conteudo } from '@/lib/tipos';

export type Parte = 'topicos' | 'resumida' | 'completa';
type Msg = { titulo: string; passagem: string; serie: string; autor_linha: string; conteudo: Conteudo };

export async function gerarPdf(m: Msg, partes: Parte[]): Promise<File> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const L = 56, T = 64, larg = doc.internal.pageSize.getWidth() - L * 2, fim = doc.internal.pageSize.getHeight() - 64;
  let y = T;
  const espaco = (h: number) => { if (y + h > fim) { doc.addPage(); y = T; } };

  const paragrafo = (txt: string, o: { tam?: number; estilo?: 'normal' | 'bold' | 'italic'; justo?: boolean; recuo?: number; cor?: [number, number, number] } = {}) => {
    const tam = o.tam ?? 12, alt = tam * 1.5, x = L + (o.recuo ?? 0), w = larg - (o.recuo ?? 0);
    doc.setFont('times', o.estilo ?? 'normal'); doc.setFontSize(tam); doc.setTextColor(...(o.cor ?? [33, 23, 26]));
    for (const bloco of String(txt || '').split(/\n+/).map((s) => s.trim()).filter(Boolean)) {
      const linhas = doc.splitTextToSize(bloco, w) as string[];
      linhas.forEach((linha, i) => {
        espaco(alt);
        const ultima = i === linhas.length - 1;
        // justifica todas as linhas, menos a última de cada parágrafo
        const palavras = linha.trim().split(/\s+/);
        if (o.justo !== false && !ultima && palavras.length > 1) {
          const ocupado = palavras.reduce((soma, pal) => soma + doc.getTextWidth(pal), 0);
          const vao = (w - ocupado) / (palavras.length - 1);
          let px = x;
          for (const pal of palavras) { doc.text(pal, px, y); px += doc.getTextWidth(pal) + vao; }
        } else doc.text(linha, x, y);
        y += alt;
      });
      y += tam * 0.45;
    }
  };
  const titulo = (txt: string) => { y += 8; espaco(40); paragrafo(txt.toUpperCase(), { tam: 11, estilo: 'bold', justo: false, cor: [74, 22, 38] }); };
  const c = m.conteudo;

  if (m.serie) paragrafo(m.serie, { tam: 10, justo: false, cor: [168, 135, 58] });
  paragrafo(m.titulo || 'Mensagem', { tam: 22, estilo: 'bold', justo: false, cor: [74, 22, 38] });
  if (m.passagem) paragrafo(m.passagem, { tam: 13, estilo: 'italic', justo: false });
  if (m.autor_linha) paragrafo(m.autor_linha, { tam: 10, justo: false, cor: [110, 96, 100] });
  doc.setDrawColor(201, 162, 74); doc.setLineWidth(1); doc.line(L, y, L + larg, y); y += 16;

  if (partes.includes('topicos') && c.topicos) {
    titulo('Tópicos');
    for (const t of c.topicos.split('\n').filter(Boolean)) paragrafo('•  ' + t, { recuo: 6 });
  }
  if (partes.includes('resumida') && c.resumida) { titulo('Mensagem resumida'); paragrafo(c.resumida); }
  if (partes.includes('completa')) {
    if (c.leitura) { titulo('Leitura bíblica'); paragrafo(c.leitura, { estilo: 'italic' }); }
    if (c.incluirRelato && c.relato) { titulo('Relato'); paragrafo(c.relato); }
    if (c.tema) { titulo('Tema'); paragrafo(c.tema, { estilo: 'italic' }); }
    if (c.intro) { titulo('Introdução'); paragrafo(c.intro); }
    c.pontos.forEach((p, i) => { titulo(`${i + 1}. ${p.titulo}`); paragrafo(p.texto); });
    if (c.aplicacao) { titulo('Aplicação'); paragrafo(c.aplicacao); }
    if (c.profetica) { titulo('Aplicação profética'); paragrafo(c.profetica); }
    if (c.conclusao) { titulo('Conclusão'); paragrafo(c.conclusao); }
  }

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i); doc.setFont('times', 'normal'); doc.setFontSize(9); doc.setTextColor(110, 96, 100);
    doc.text(`Púlpito · ${i}/${total}`, L + larg, fim + 30, { align: 'right' });
  }
  const nome = (m.titulo || 'mensagem').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60) || 'mensagem';
  return new File([doc.output('blob')], `${nome}.pdf`, { type: 'application/pdf' });
}

/** Compartilha pelo menu do sistema (celular) ou baixa o arquivo (computador). */
export async function compartilharArquivo(arquivo: File, titulo: string): Promise<'compartilhado' | 'baixado' | 'cancelado'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [arquivo] })) {
    try { await nav.share({ files: [arquivo], title: titulo }); return 'compartilhado'; }
    catch (e) { if ((e as Error)?.name === 'AbortError') return 'cancelado'; }
  }
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url; a.download = arquivo.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'baixado';
}
