'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatarRef, limparVerso, norm, type BibliaDados } from '@/lib/biblia';
import type { ModoComentario, Sugestao } from '@/lib/tipos';
import { lerRef } from '@/lib/biblia';
import { chamar, chamarFluxo, ErroApi } from '@/lib/cliente/api';
import { carregarBiblia } from '@/lib/cliente/bibliaDados';
import { destacar, useDados } from '@/lib/cliente/dados';
import { gravar, ler, pref } from '@/lib/cliente/local';
import { supa } from '@/lib/cliente/supabase';
import { Cabecalho, Carregando } from './Cabecalho';
import { ir, useApp } from './contexto';

const CORES: Record<string, string> = { am: '#f3d36b', vd: '#9fd6a3', az: '#9cc6f0', rs: '#f2a7c3' };
const NOME_COR: Record<string, string> = { am: 'amarelo', vd: 'verde', az: 'azul', rs: 'rosa' };
const MODOS: [ModoComentario, string][] = [['resumido', 'Resumido'], ['completo', 'Completo'], ['aprofundar', 'Aprofundar']];
type Comentarios = Record<string, string>; // chave "versiculo:modo"
type Achado = { l: number; c: number; v: number };

/** Texto do versículo com as palavras acrescentadas ([...]) em itálico. */
function TextoVerso({ t, termos }: { t: string; termos?: string[] }) {
  const partes = t.split(/(\[[^\]]*\])/).filter(Boolean);
  return <>{partes.map((p, i) => (p.startsWith('[') ? <i key={i}>{p.slice(1, -1)}</i> : <Marcado key={i} t={p} termos={termos} />))}</>;
}
function Marcado({ t, termos }: { t: string; termos?: string[] }) {
  if (!termos?.length) return <>{t}</>;
  const n = norm(t);
  const cortes: [number, number][] = [];
  for (const termo of termos) { let i = n.indexOf(termo); while (i >= 0) { cortes.push([i, i + termo.length]); i = n.indexOf(termo, i + termo.length); } }
  if (!cortes.length || n.length !== t.length) return <>{t}</>;
  cortes.sort((a, b) => a[0] - b[0]);
  const out: React.ReactNode[] = []; let pos = 0;
  cortes.forEach(([a, b], i) => { if (a < pos) return; out.push(t.slice(pos, a), <mark key={i}>{t.slice(a, b)}</mark>); pos = b; });
  out.push(t.slice(pos));
  return <>{out}</>;
}

/** Comentário em blocos: cada [Fonte] vira um parágrafo com o nome em negrito. */
function BlocoComentario({ texto }: { texto: string }) {
  const blocos = texto.split(/(?=\[[^\]\n]{2,30}\])|(?=Para a prega[cç][aã]o:)/).map((s) => s.trim()).filter(Boolean);
  return <>{blocos.map((b, i) => {
    const m = b.match(/^\[([^\]]{2,30})\]\s*([\s\S]*)$/) || b.match(/^(Para a prega[cç][aã]o):\s*([\s\S]*)$/);
    return m ? <p key={i}><b>{m[1]}:</b> {m[2]}</p> : <p key={i}>{b}</p>;
  })}</>;
}

export function Biblia({ alvo }: { alvo: number[] }) {
  const { online, avisar } = useApp();
  const dados = useDados();
  const [biblia, setBiblia] = useState<BibliaDados | null>(null);
  const [falha, setFalha] = useState(false);
  const [pos, setPos] = useState<{ l: number; c: number }>(() => pref.ler('biblia-pos', { l: 42, c: 0 }));
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [tam, setTam] = useState<number>(() => pref.ler('biblia-tam', 20));
  const [verCom, setVerCom] = useState<boolean>(() => pref.ler('biblia-com', true));
  const [coms, setComs] = useState<Comentarios>({});
  const [gerando, setGerando] = useState<{ chave: string; texto: string } | null>(null);
  const [busca, setBusca] = useState('');
  const [escopo, setEscopo] = useState('toda');
  const [achados, setAchados] = useState<{ titulo: string; lista: Achado[]; termos: string[]; mostrar: number } | null>(null);
  const [descricao, setDescricao] = useState('');
  const [encontrados, setEncontrados] = useState<Sugestao[] | null>(null);
  const [procurando, setProcurando] = useState(false);
  const rolarPara = useRef<number | null>(null);
  const indice = useRef<string[][][] | null>(null);

  useEffect(() => { carregarBiblia().then(setBiblia).catch(() => setFalha(true)); }, []);

  // endereço #/biblia/livro/capítulo/versículo
  const chaveAlvo = alvo.join('.');
  useEffect(() => {
    const [l, c, v] = alvo;
    if (Number.isInteger(l) && Number.isInteger(c) && l >= 0 && l < 66) { setPos({ l, c }); rolarPara.current = Number.isInteger(v) ? v : null; setSel(new Set(Number.isInteger(v) ? [v] : [])); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveAlvo]);

  const cap = biblia?.[pos.l]?.[2]?.[pos.c];
  const chaveCap = `com:${pos.l}:${pos.c}`;

  // comentários já gerados deste capítulo: do aparelho e, com internet, do cache compartilhado
  useEffect(() => {
    let vivo = true;
    setComs({}); setGerando(null);
    pref.gravar('biblia-pos', pos);
    ler<Comentarios>(chaveCap, {}).then((local) => { if (vivo) setComs((c) => ({ ...local, ...c })); });
    if (navigator.onLine) {
      supa().from('comentarios_cache').select('versiculo, modo, texto').eq('livro', pos.l).eq('capitulo', pos.c).then(({ data }) => {
        if (!vivo || !data?.length) return;
        const remoto: Comentarios = {};
        for (const d of data) remoto[`${d.versiculo}:${d.modo}`] = d.texto;
        setComs((c) => { const junto = { ...c, ...remoto }; void gravar(chaveCap, junto); return junto; });
      });
    }
    return () => { vivo = false; };
  }, [pos, chaveCap]);

  useEffect(() => {
    if (!cap) return;
    const v = rolarPara.current;
    rolarPara.current = null;
    if (v) requestAnimationFrame(() => document.getElementById(`v${v}`)?.scrollIntoView({ block: 'center' }));
    else window.scrollTo(0, 0);
  }, [cap, pos]);

  const irPara = (l: number, c: number, v?: number) => { setAchados(null); setEncontrados(null); ir(`/biblia/${l}/${c}${v ? '/' + v : ''}`); };
  const vizinho = (d: number) => {
    if (!biblia) return;
    let { l, c } = pos; c += d;
    if (c < 0) { l--; if (l < 0) return; c = biblia[l][2].length - 1; }
    else if (c >= biblia[l][2].length) { l++; if (l > 65) return; c = 0; }
    irPara(l, c);
  };

  async function comentar(v: number, modo: ModoComentario) {
    if (gerando) { avisar('Aguarde terminar o comentário em andamento'); return; }
    if (!online) { avisar('Sem internet: os comentários novos precisam de conexão'); return; }
    const chave = `${v}:${modo}`;
    setGerando({ chave, texto: '' });
    try {
      const texto = (await chamarFluxo('/api/biblia/comentario', { livro: pos.l, capitulo: pos.c, versiculo: v, modo }, (t) => setGerando({ chave, texto: t }))).trim();
      setComs((c) => { const junto = { ...c, [chave]: texto }; void gravar(chaveCap, junto); return junto; });
    } catch (e) { avisar(e instanceof ErroApi ? e.message : 'Não foi possível gerar o comentário'); }
    finally { setGerando(null); }
  }

  function tocar(v: number) { const n = new Set(sel); if (n.has(v)) n.delete(v); else n.add(v); setSel(n); }
  const selOrdenada = useMemo(() => [...sel].sort((a, b) => a - b), [sel]);
  function pintar(cor: string) { destacar(selOrdenada.map((v) => `${pos.l}.${pos.c}.${v}`), cor); setSel(new Set()); }
  async function copiar() {
    if (!cap || !biblia) return;
    const faixas: string[] = []; let ini = selOrdenada[0], ant = ini;
    for (const v of [...selOrdenada.slice(1), -1]) { if (v !== ant + 1) { faixas.push(ini === ant ? `${ini}` : `${ini}-${ant}`); ini = v; } ant = v; }
    const texto = selOrdenada.map((v) => `${v} ${limparVerso(cap[v - 1])}`).join('\n') + `\n(${biblia[pos.l][1]} ${pos.c + 1}:${faixas.join(',')} — Bíblia Livre)`;
    try { await navigator.clipboard.writeText(texto); avisar('Versículos copiados'); setSel(new Set()); } catch { avisar('Não foi possível copiar'); }
  }

  function buscar(e: React.FormEvent) {
    e.preventDefault();
    if (!biblia) return;
    const bruto = busca.trim();
    const frase = /^["“].*["”]$/.test(bruto);
    const q = norm(bruto.replace(/["“”]/g, ''));
    if (q.length < 2) { avisar('Digite ao menos 2 letras'); return; }
    // referência digitada (ex.: "Jo 3:16") leva direto ao texto
    const ref = lerRef(bruto);
    if (ref && biblia[ref.l][2][ref.c]) { irPara(ref.l, ref.c, ref.v); return; }
    indice.current ??= biblia.map((livro) => livro[2].map((c) => c.map((t) => norm(limparVerso(t)))));
    const termos = frase ? [q] : q.split(/\s+/).filter(Boolean);
    let ini = 0, fim = 66;
    if (escopo === 'at') fim = 39; else if (escopo === 'nt') ini = 39; else if (escopo === 'livro') { ini = pos.l; fim = pos.l + 1; }
    const lista: Achado[] = [];
    for (let l = ini; l < fim; l++) indice.current[l].forEach((c, ci) => c.forEach((t, vi) => { if (termos.every((x) => t.includes(x))) lista.push({ l, c: ci, v: vi + 1 }); }));
    setAchados({ titulo: `${lista.length.toLocaleString('pt-BR')} ${lista.length === 1 ? 'versículo' : 'versículos'} com “${bruto}”`, lista, termos, mostrar: 100 });
  }
  function verDestaques() {
    const lista = Object.keys(dados.destaques).map((r) => { const [l, c, v] = r.split('.').map(Number); return { l, c, v }; }).sort((a, b) => a.l - b.l || a.c - b.c || a.v - b.v);
    setAchados({ titulo: `Meus destaques · ${lista.length}`, lista, termos: [], mostrar: 100 });
  }
  async function encontrar(e: React.FormEvent) {
    e.preventDefault();
    if (!online) { avisar('Sem internet: esta busca usa o assistente'); return; }
    setProcurando(true); setEncontrados(null);
    try { setEncontrados((await chamar<{ passagens: Sugestao[] }>('/api/biblia/encontrar', { corpo: { descricao } })).passagens); }
    catch (err) { avisar(err instanceof ErroApi ? err.message : 'Não foi possível buscar'); }
    finally { setProcurando(false); }
  }

  if (falha) return (<><Cabecalho titulo="Bíblia" /><p className="p-8 text-center text-mute">Não foi possível carregar a Bíblia. Abra o app uma vez com internet para guardá-la no aparelho.</p></>);
  if (!biblia || !cap) return (<><Cabecalho titulo="Bíblia" /><Carregando texto="Abrindo a Bíblia…" /></>);

  return (
    <>
      <Cabecalho titulo="Bíblia" sub="Bíblia Livre">
        <button type="button" className="grid h-11 w-9 place-items-center rounded-xl text-white hover:bg-white/10" onClick={() => { const n = Math.max(15, tam - 1); setTam(n); pref.gravar('biblia-tam', n); }} aria-label="Diminuir a letra">A−</button>
        <button type="button" className="grid h-11 w-9 place-items-center rounded-xl text-lg text-white hover:bg-white/10" onClick={() => { const n = Math.min(30, tam + 1); setTam(n); pref.gravar('biblia-tam', n); }} aria-label="Aumentar a letra">A+</button>
      </Cabecalho>
      <main className="mx-auto flex max-w-3xl flex-col gap-3 p-4">
        <div className="flex gap-2">
          <select className="campo flex-[2]" aria-label="Livro" value={pos.l} onChange={(e) => irPara(Number(e.target.value), 0)}>
            <optgroup label="Antigo Testamento">{biblia.slice(0, 39).map((b, i) => <option key={i} value={i}>{b[1]}</option>)}</optgroup>
            <optgroup label="Novo Testamento">{biblia.slice(39).map((b, i) => <option key={i + 39} value={i + 39}>{b[1]}</option>)}</optgroup>
          </select>
          <select className="campo flex-1" aria-label="Capítulo" value={pos.c} onChange={(e) => irPara(pos.l, Number(e.target.value))}>
            {biblia[pos.l][2].map((_, i) => <option key={i} value={i}>Cap. {i + 1}</option>)}
          </select>
        </div>

        <details className="cartao" open={!!achados}>
          <summary className="cursor-pointer font-semibold">Buscar na Bíblia</summary>
          <form onSubmit={buscar} className="mt-3 flex flex-col gap-2">
            <input className="campo" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder='Palavras, "frase exata" ou referência (Jo 3:16)' aria-label="Buscar" />
            <div className="flex gap-2">
              <select className="campo" value={escopo} onChange={(e) => setEscopo(e.target.value)} aria-label="Onde buscar">
                <option value="toda">Toda a Bíblia</option><option value="at">Antigo Testamento</option><option value="nt">Novo Testamento</option><option value="livro">Só {biblia[pos.l][1]}</option>
              </select>
              <button type="submit" className="btn btn-pri">Buscar</button>
            </div>
            <button type="button" className="btn btn-mini self-start" onClick={verDestaques}>Ver meus destaques</button>
          </form>
        </details>

        <details className="cartao">
          <summary className="cursor-pointer font-semibold">✦ Encontrar passagem pelo contexto</summary>
          <form onSubmit={encontrar} className="mt-3 flex flex-col gap-2">
            <textarea className="campo" rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={1000} required placeholder="Descreva a história. Ex.: o profeta que fugiu e se escondeu numa caverna, e Deus falou com ele numa voz suave" aria-label="Descrição da passagem" />
            <button type="submit" className="btn btn-ia" disabled={procurando || !online}>{procurando ? 'Procurando…' : 'Encontrar'}</button>
            {!online ? <p className="ajuda m-0">Precisa de internet.</p> : null}
          </form>
          {encontrados ? (encontrados.length ? (
            <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
              {encontrados.map((p) => { const r = lerRef(p.ref); return (
                <li key={p.ref} className="rounded-xl border border-line p-3">
                  <b>{p.ref}</b>{p.titulo ? ` — ${p.titulo}` : ''}<span className="block text-[14.5px]">{p.motivo}</span>
                  {r ? <button type="button" className="btn btn-mini mt-2" onClick={() => irPara(r.l, r.c, r.v)}>Ir ao texto</button> : null}
                </li>); })}
            </ul>) : <p className="mt-3 text-mute">Não encontrei uma passagem que corresponda. Tente descrever de outro jeito.</p>) : null}
        </details>

        {achados ? (
          <section className="cartao" aria-label="Resultados">
            <h3 className="mb-2 flex items-center justify-between gap-2 text-lg"><span>{achados.titulo}</span><button type="button" className="btn btn-mini" onClick={() => setAchados(null)}>Fechar</button></h3>
            {achados.lista.length ? (
              <div className="flex flex-col gap-1.5">
                {achados.lista.slice(0, achados.mostrar).map(({ l, c, v }) => {
                  const cor = dados.destaques[`${l}.${c}.${v}`];
                  return (
                    <button key={`${l}.${c}.${v}`} type="button" className="rounded-xl border border-line bg-soft p-2.5 text-left text-[15px]" onClick={() => irPara(l, c, v)}>
                      <b className="flex items-center gap-1.5 text-wine">{cor ? <span className="inline-block h-3 w-3 rounded-full" style={{ background: CORES[cor] }} /> : null}{biblia[l][1]} {c + 1}:{v}</b>
                      <TextoVerso t={biblia[l][2][c]?.[v - 1] || ''} termos={achados.termos} />
                    </button>);
                })}
                {achados.lista.length > achados.mostrar ? <button type="button" className="btn" onClick={() => setAchados({ ...achados, mostrar: achados.mostrar + 100 })}>Mostrar mais ({achados.lista.length - achados.mostrar} restantes)</button> : null}
              </div>
            ) : <p className="m-0 text-mute">Nenhum versículo encontrado.</p>}
          </section>
        ) : null}

        <label className="flex items-center gap-2 text-[14.5px]"><input type="checkbox" className="h-5 w-5" checked={verCom} onChange={(e) => { setVerCom(e.target.checked); pref.gravar('biblia-com', e.target.checked); }} />Mostrar os botões de comentário abaixo de cada versículo</label>
        {verCom ? <p className="ajuda m-0">Toque em Resumido, Completo ou Aprofundar abaixo do versículo que quiser estudar. Os comentários são escritos pelo assistente na linha de estudo das fontes — não são as notas impressas; confira no seu exemplar.</p> : null}

        <article className="cartao" style={{ fontSize: tam, fontFamily: 'var(--font-titulo)', lineHeight: 1.7 }}>
          <h2 className="mb-3 text-[1.3em] text-wine">{biblia[pos.l][1]} {pos.c + 1}</h2>
          {cap.map((t, i) => {
            const v = i + 1;
            const cor = dados.destaques[`${pos.l}.${pos.c}.${v}`];
            const prontos = MODOS.filter(([m]) => coms[`${v}:${m}`]);
            const faltam = MODOS.filter(([m]) => !coms[`${v}:${m}`]);
            const ativo = gerando && gerando.chave.startsWith(`${v}:`) ? gerando : null;
            return (
              <div key={v}>
                <p id={`v${v}`} className="verso" data-sel={sel.has(v) ? '1' : undefined} onClick={() => tocar(v)} style={cor ? { background: CORES[cor], color: '#21171a' } : undefined}>
                  <sup>{v}</sup><TextoVerso t={t} />
                </p>
                {prontos.map(([m, rotulo]) => (
                  <div key={m} className="comentario"><p className="!mb-1 text-[.85em] font-semibold uppercase tracking-wide opacity-80">Comentário {rotulo.toLowerCase()}</p><BlocoComentario texto={coms[`${v}:${m}`]} /></div>
                ))}
                {ativo ? <div className="comentario" role="status"><BlocoComentario texto={ativo.texto || 'Escrevendo o comentário…'} /></div> : null}
                {verCom && faltam.length && !ativo ? (
                  <div className="mb-2 ml-[1.1em] mt-1 flex flex-wrap gap-1.5">
                    {faltam.map(([m, rotulo]) => <button key={m} type="button" className="gcom" disabled={!!gerando} onClick={() => comentar(v, m)} aria-label={`Comentário ${rotulo.toLowerCase()} do versículo ${v}`}>✦ {rotulo}</button>)}
                  </div>
                ) : null}
              </div>
            );
          })}
        </article>

        <div className="flex gap-2">
          <button type="button" className="btn flex-1" onClick={() => vizinho(-1)} disabled={pos.l === 0 && pos.c === 0}>← Anterior</button>
          <button type="button" className="btn flex-1" onClick={() => vizinho(1)} disabled={pos.l === 65 && pos.c === biblia[65][2].length - 1}>Próximo →</button>
        </div>
        <p className="ajuda m-0 text-center">Bíblia Livre (BLIVRE) © 2018 Diego Santos, Mario Sérgio e Marco Teles — licença CC BY 4.0. Dados: midvash/bible-data.</p>
      </main>

      {sel.size ? (
        <div className="fixed inset-x-0 bottom-[84px] z-30 mx-auto flex max-w-md flex-wrap items-center justify-center gap-2 rounded-2xl border border-line bg-paper p-2 shadow-xl" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} role="toolbar" aria-label="Versículos selecionados">
          <span className="px-1 text-[14px] font-semibold">{formatarRef({ l: pos.l, c: pos.c, v: selOrdenada[0] })}{sel.size > 1 ? ` +${sel.size - 1}` : ''}</span>
          {Object.entries(CORES).map(([k, cor]) => <button key={k} type="button" className="h-9 w-9 rounded-full border border-line" style={{ background: cor }} onClick={() => pintar(k)} aria-label={`Destacar em ${NOME_COR[k]}`} />)}
          <button type="button" className="btn btn-mini" onClick={() => pintar('')}>Tirar cor</button>
          <button type="button" className="btn btn-mini" onClick={copiar}>Copiar</button>
          <button type="button" className="btn btn-mini" onClick={() => setSel(new Set())} aria-label="Limpar seleção">✕</button>
        </div>
      ) : null}
    </>
  );
}
