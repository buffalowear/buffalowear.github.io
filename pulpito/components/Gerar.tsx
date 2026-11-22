'use client';
import { useEffect, useRef, useState } from 'react';
import { lerRef, transcreverCitacoes, versiculos, type BibliaDados } from '@/lib/biblia';
import { lerMensagem } from '@/lib/formato';
import { OCASIOES, TIPOS_SERMAO, type Conteudo, type Orientacoes, type Sugestao } from '@/lib/tipos';
import { chamar, chamarFluxo, ErroApi } from '@/lib/cliente/api';
import { carregarBiblia } from '@/lib/cliente/bibliaDados';
import { novaMensagem, salvarMensagem } from '@/lib/cliente/dados';
import { useFontes } from '@/lib/cliente/fontes';
import { Cabecalho } from './Cabecalho';
import { ir, useApp } from './contexto';
import { AbasMensagem, VistaMensagem, type AbaMsg } from './VistaMensagem';

const DONS = ['Profecia', 'Visão', 'Revelação', 'Línguas e interpretação', 'Palavra de sabedoria'];

/** Troca as marcações {{ref}} de todos os campos pelo texto da Bíblia do app. */
function aplicarCitacoes(c: Conteudo, biblia: BibliaDados | null): Conteudo {
  const t = (s: string) => transcreverCitacoes(s, biblia);
  const notas: Record<string, string> = {};
  for (const k of Object.keys(c.notas)) notas[k] = t(c.notas[k]);
  return { ...c, relato: t(c.relato), tema: t(c.tema), intro: t(c.intro), pontos: c.pontos.map((p) => ({ titulo: p.titulo, texto: t(p.texto) })), aplicacao: t(c.aplicacao), profetica: t(c.profetica), conclusao: t(c.conclusao), topicos: t(c.topicos), resumida: t(c.resumida), notas };
}

export function Gerar() {
  const { perfil, online, avisar } = useApp();
  const fontes = useFontes();
  const [modo, setModo] = useState<'passagem' | 'contexto'>('passagem');
  const [f, setF] = useState({ passagem: '', contexto: '', dons: '', descricao: '', comentarios: '', linha: '', objetivos: '', aplicacoes: '', serie: '', publico: '', ocasiao: OCASIOES[0] as string, tipo: 'Expositivo', incluirRelato: true });
  const [fase, setFase] = useState<'form' | 'sugerindo' | 'escolha' | 'gerando'>('form');
  const [sugs, setSugs] = useState<Sugestao[]>([]);
  const [sel, setSel] = useState(0);
  const [status, setStatus] = useState('');
  const [bruto, setBruto] = useState('');
  const [aba, setAba] = useState<AbaMsg>('completa');
  const [biblia, setBiblia] = useState<BibliaDados | null>(null);
  const cancelar = useRef<AbortController | null>(null);
  const listaSugs = useRef<HTMLElement | null>(null);
  const campo = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  useEffect(() => { carregarBiblia().then(setBiblia).catch(() => {}); }, []);
  useEffect(() => () => cancelar.current?.abort(), []);

  const orientacoes = (extra: Partial<Orientacoes> = {}): Orientacoes => ({
    contexto: modo === 'contexto' ? f.contexto : '', dons: f.dons, descricao: f.descricao, comentarios: f.comentarios, linha: f.linha,
    objetivos: f.objetivos, aplicacoes: f.aplicacoes, publico: f.publico, ocasiao: f.ocasiao, ...extra,
  });
  const erro = (e: unknown) => { const m = e instanceof ErroApi ? e.message : 'Não foi possível concluir. Tente de novo.'; setStatus(m); avisar(m); };

  async function sugerir(automatico: boolean, evitar: string[] = []) {
    if (f.contexto.trim().length < 10) { avisar('Descreva o contexto da mensagem'); return; }
    setFase('sugerindo'); setStatus('Lendo o contexto e procurando passagens adequadas…');
    try {
      const r = await chamar<{ passagens: Sugestao[] }>('/api/gerar/sugestoes', { corpo: { contexto: f.contexto, orientacoes: orientacoes(), tipo: f.tipo, incluirRelato: f.incluirRelato, evitar } });
      setSugs(r.passagens); setSel(0);
      if (automatico) { avisar('Escolha automática: ' + r.passagens[0].ref); await gerar(r.passagens[0], r.passagens); }
      else { setFase('escolha'); setStatus(''); setTimeout(() => listaSugs.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80); }
    } catch (e) { setFase(sugs.length ? 'escolha' : 'form'); erro(e); }
  }

  async function gerar(escolhida?: Sugestao, lista: Sugestao[] = sugs) {
    const passagem = escolhida ? escolhida.ref : f.passagem.trim();
    if (!passagem) { avisar('Informe a passagem bíblica'); return; }
    if (!escolhida && !lerRef(passagem)) { avisar('Não reconheci essa passagem. Escreva assim: João 3:1-16'); return; }
    const orient = orientacoes(escolhida ? { escolha: [escolhida.titulo, escolhida.motivo].filter(Boolean).join(' — ') } : {});
    setFase('gerando'); setBruto(''); setAba('completa'); setStatus(`Desenvolvendo a mensagem sobre ${passagem}…`);
    cancelar.current = new AbortController();
    try {
      const texto = await chamarFluxo('/api/gerar/mensagem', { passagem, incluirRelato: f.incluirRelato, tipo: f.tipo, serie: f.serie, orientacoes: orient }, setBruto, cancelar.current.signal);
      const lida = lerMensagem(texto);
      if (!lida.conteudo.pontos.length && !lida.conteudo.resumida) throw new ErroApi(502, 'A mensagem veio incompleta. Tente de novo.');
      const dados = biblia || (await carregarBiblia().catch(() => null));
      const ref = texto.match(/^@@PASSAGEM (.+)$/m)?.[1]?.trim() || passagem;
      const conteudo = { ...aplicarCitacoes(lida.conteudo, dados), incluirRelato: f.incluirRelato };
      const m = novaMensagem(perfil.id, { titulo: lida.titulo || `Mensagem sobre ${ref}`, passagem: ref, serie: f.serie.trim(), tipo: f.tipo, conteudo });
      salvarMensagem(m, orient);
      const aviso = texto.match(/^@@AVISO (.+)$/m)?.[1];
      avisar(aviso || 'Mensagem desenvolvida. Revise e confira as citações.');
      ir(`/mensagens/${m.id}`);
    } catch (e) {
      setFase(lista.length && modo === 'contexto' ? 'escolha' : 'form');
      erro(e);
    } finally { cancelar.current = null; }
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!online) { avisar('Sem internet: gerar com o assistente precisa de conexão'); return; }
    if (modo === 'contexto') void sugerir(false); else void gerar();
  }

  const previa = (ref: string) => {
    const r = biblia ? lerRef(ref) : null;
    if (!r || !biblia) return '';
    const t = versiculos(biblia, { ...r, v: r.v ?? 1, v2: (r.v ?? 1) + 1 }).map(([n, x]) => `${n} ${x}`).join(' ');
    return t.length > 220 ? t.slice(0, 220).replace(/\s\S*$/, '') + '…' : t;
  };

  if (fase === 'gerando') {
    const lida = lerMensagem(bruto);
    const c = aplicarCitacoes(lida.conteudo, biblia);
    return (
      <>
        <Cabecalho titulo="Gerando…" sub={status} />
        <main className="mx-auto flex max-w-3xl flex-col gap-3 p-4">
          <p className="aviso m-0" role="status">{status} Leva de um a três minutos. O texto aparece abaixo conforme é escrito — mantenha esta tela aberta.</p>
          {lida.titulo ? <h2 className="text-[26px] text-wine">{lida.titulo}</h2> : null}
          <AbasMensagem aba={aba} mudar={setAba} />
          <article className="cartao" style={{ fontSize: 18 }}><VistaMensagem c={{ ...c, incluirRelato: true }} aba={aba} fontes={fontes} /></article>
          <button type="button" className="btn btn-perigo" onClick={() => cancelar.current?.abort()}>Cancelar geração</button>
        </main>
      </>
    );
  }

  return (
    <>
      <Cabecalho titulo="Gerar mensagem" sub="O assistente escreve; você revisa" />
      <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
        {!online ? <p className="aviso m-0" role="alert">Você está sem internet. A geração com o assistente só funciona com conexão.</p> : null}

        <div className="flex gap-2" role="group" aria-label="Modo de geração">
          <button type="button" className="chip flex-1" aria-pressed={modo === 'passagem'} onClick={() => { setModo('passagem'); setFase('form'); }}>A partir de uma passagem</button>
          <button type="button" className="chip flex-1" aria-pressed={modo === 'contexto'} onClick={() => setModo('contexto')}>A partir de um contexto</button>
        </div>

        <form onSubmit={enviar} className={`cartao flex flex-col gap-3 ${fase === 'sugerindo' ? 'ocupado' : ''}`}>
          {modo === 'passagem' ? (
            <div><label className="rotulo" htmlFor="gPass">Passagem bíblica *</label>
              <input id="gPass" className="campo" value={f.passagem} onChange={campo('passagem')} placeholder="Ex.: Lucas 15:11-24" maxLength={80} required />
              {f.passagem && biblia && previa(f.passagem) ? <p className="ajuda italic">{previa(f.passagem)}</p> : null}</div>
          ) : (
            <div><label className="rotulo" htmlFor="gCtx">Contexto ou tema da mensagem *</label>
              <textarea id="gCtx" className="campo" rows={4} value={f.contexto} onChange={campo('contexto')} placeholder="Ex.: culto de jovens; a igreja atravessa um tempo de desânimo e precisa ser despertada para a oração" maxLength={3000} required />
              <p className="ajuda">O assistente sugere 10 passagens; você escolhe uma, pede outras 10 ou deixa no automático.</p></div>
          )}

          <div><label className="rotulo" htmlFor="gDons">Dons espirituais <span className="font-normal text-mute">(opcional)</span></label>
            <div className="mb-1.5 flex flex-wrap gap-1.5">{DONS.map((d) => <button key={d} type="button" className="chip" style={{ minHeight: 30, fontSize: 13 }} onClick={() => setF({ ...f, dons: (f.dons.trim() ? f.dons.replace(/\s*$/, '') + '\n' : '') + d + ': ' })}>{d}</button>)}</div>
            <textarea id="gDons" className="campo" rows={3} value={f.dons} onChange={campo('dons')} maxLength={3000} placeholder="O que o Senhor falou pelos dons para este culto" />
            <p className="ajuda">Quando preenchido, a mensagem aplica esse direcionamento, confirmando-o pela Palavra.</p></div>

          <div><label className="rotulo" htmlFor="gDesc">Descrição da mensagem</label><textarea id="gDesc" className="campo" rows={3} value={f.descricao} onChange={campo('descricao')} maxLength={3000} /></div>
          <div><label className="rotulo" htmlFor="gCom">Comentários</label><textarea id="gCom" className="campo" rows={3} value={f.comentarios} onChange={campo('comentarios')} maxLength={3000} /></div>
          <div><label className="rotulo" htmlFor="gLinha">Linha de desenvolvimento</label><textarea id="gLinha" className="campo" rows={3} value={f.linha} onChange={campo('linha')} maxLength={3000} placeholder="Um item por linha: cada item vira um ponto da mensagem" /></div>
          <div><label className="rotulo" htmlFor="gObj">Objetivos</label><textarea id="gObj" className="campo" rows={2} value={f.objetivos} onChange={campo('objetivos')} maxLength={2000} /></div>
          <div><label className="rotulo" htmlFor="gApl">Aplicações</label><textarea id="gApl" className="campo" rows={2} value={f.aplicacoes} onChange={campo('aplicacoes')} maxLength={2000} /></div>

          <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={f.incluirRelato} onChange={(e) => setF({ ...f, incluirRelato: e.target.checked })} />Incluir o relato (a história do texto)</label>

          <details>
            <summary className="cursor-pointer font-semibold">Mais opções</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div><label className="rotulo" htmlFor="gTipo">Tipo de sermão</label><select id="gTipo" className="campo" value={f.tipo} onChange={campo('tipo')}>{TIPOS_SERMAO.map((t) => <option key={t}>{t}</option>)}</select></div>
              <div><label className="rotulo" htmlFor="gOc">Ocasião</label><select id="gOc" className="campo" value={f.ocasiao} onChange={campo('ocasiao')}>{OCASIOES.map((o) => <option key={o}>{o}</option>)}</select></div>
              <div><label className="rotulo" htmlFor="gPub">Público</label><input id="gPub" className="campo" value={f.publico} onChange={campo('publico')} maxLength={120} placeholder="igreja em geral" /></div>
              <div><label className="rotulo" htmlFor="gSerie">Série</label><input id="gSerie" className="campo" value={f.serie} onChange={campo('serie')} maxLength={120} /></div>
            </div>
          </details>

          <p className="ajuda m-0">Não escreva dados pessoais de terceiros nas orientações: o texto é enviado ao serviço de IA.</p>
          <button type="submit" className="btn btn-pri" disabled={!online || fase === 'sugerindo'}>{fase === 'sugerindo' ? 'Analisando o contexto…' : modo === 'contexto' ? '✦ Sugerir 10 passagens' : '✦ Desenvolver mensagem completa'}</button>
          {modo === 'contexto' ? <button type="button" className="btn btn-ia" disabled={!online || fase === 'sugerindo'} onClick={() => sugerir(true)}>Automático: escolher a passagem e gerar</button> : null}
          {status && fase !== 'escolha' ? <p className="m-0 text-[14.5px] text-mute" role="status">{status}</p> : null}
        </form>

        {modo === 'contexto' && fase === 'escolha' && sugs.length ? (
          <section ref={listaSugs} className="cartao flex scroll-mt-20 flex-col gap-3" aria-label="Passagens sugeridas">
            <h2 className="text-xl">Escolha o texto bíblico</h2>
            <p className="m-0 text-[14.5px] text-mute">{sugs.length} passagens que se enquadram no seu contexto, da mais para a menos indicada.</p>
            <div className="flex flex-col gap-2" role="radiogroup">
              {sugs.map((s, i) => (
                <label key={s.ref} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${sel === i ? 'border-gold bg-goldsoft' : 'border-line'}`}>
                  <input type="radio" name="sug" className="mt-1 h-5 w-5 flex-none" checked={sel === i} onChange={() => setSel(i)} />
                  <span>
                    <b>{i + 1}. {s.ref}</b>{i === 0 ? <span className="etiqueta ml-2">Mais indicada</span> : null}
                    {s.titulo ? <span className="block font-semibold">{s.titulo}</span> : null}
                    <span className="block text-[14.5px]">{s.motivo}</span>
                    {previa(s.ref) ? <q className="mt-1 block text-[14px] italic text-mute">{previa(s.ref)}</q> : null}
                  </span>
                </label>
              ))}
            </div>
            <button type="button" className="btn btn-pri" onClick={() => gerar(sugs[sel])}>✦ Gerar com a passagem escolhida</button>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn flex-1" onClick={() => gerar(sugs[0])}>Escolha automática</button>
              <button type="button" className="btn flex-1" onClick={() => sugerir(false, sugs.map((s) => s.ref))}>Sugerir outras 10</button>
            </div>
            {status ? <p className="m-0 text-[14.5px] text-mute" role="status">{status}</p> : null}
          </section>
        ) : null}
      </main>
    </>
  );
}
