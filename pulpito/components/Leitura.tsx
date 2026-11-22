'use client';
import { useState } from 'react';
import { mensagemEmTexto } from '@/lib/formato';
import { OCASIOES, ROTULO_SITUACAO, SITUACOES, type Mensagem, type Pregacao } from '@/lib/tipos';
import { apagarMensagem, apagarPregacao, novoId, salvarMensagem, salvarPregacao, useDados } from '@/lib/cliente/dados';
import { useFontes } from '@/lib/cliente/fontes';
import { pref } from '@/lib/cliente/local';
import { compartilharArquivo, gerarPdf, type Parte } from '@/lib/cliente/pdf';
import { Cabecalho, Carregando, Confirmar } from './Cabecalho';
import { ir, useApp } from './contexto';
import { IcoCadeado, IcoGlobo } from './Icones';
import { AbasMensagem, VistaMensagem, type AbaMsg } from './VistaMensagem';

const dataBR = (d: string) => d.split('-').reverse().join('/');

/** Leitura de uma mensagem, com as ações do autor. */
export function Leitura({ id }: { id: string }) {
  const { perfil, avisar } = useApp();
  const dados = useDados();
  const fontes = useFontes();
  const [aba, setAba] = useState<AbaMsg>('completa');
  const [tam, setTam] = useState<number>(() => pref.ler('leitura-tam', 19));
  const [apagar, setApagar] = useState(false);
  const [exportar, setExportar] = useState(false);
  const m = dados.mensagens.find((x) => x.id === id);

  if (!dados.pronto) return <Carregando />;
  if (!m) return (<><Cabecalho titulo="Mensagem" voltar="/mensagens" /><p className="p-8 text-center text-mute">Mensagem não encontrada. Ela pode ter sido apagada ou deixado de ser pública.</p></>);

  const minha = m.autor_id === perfil.id;
  const orient = minha ? dados.orientacoes[m.id] : undefined;
  const pregs = minha ? dados.pregacoes.filter((p) => p.mensagem_id === m.id).sort((a, b) => b.data.localeCompare(a.data)) : [];
  const mudar = (parte: Partial<Mensagem>) => salvarMensagem({ ...m, ...parte });
  const zoom = (d: number) => { const n = Math.max(15, Math.min(28, tam + d)); setTam(n); pref.gravar('leitura-tam', n); };

  return (
    <>
      <Cabecalho titulo={m.titulo || 'Sem título'} sub={m.passagem} voltar="/mensagens">
        <button type="button" className="grid h-11 w-9 place-items-center rounded-xl text-white hover:bg-white/10" onClick={() => zoom(-1)} aria-label="Diminuir a letra">A−</button>
        <button type="button" className="grid h-11 w-9 place-items-center rounded-xl text-lg text-white hover:bg-white/10" onClick={() => zoom(1)} aria-label="Aumentar a letra">A+</button>
      </Cabecalho>
      <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
        <div>
          {m.serie ? <p className="m-0 text-[13px] font-semibold uppercase tracking-wide text-gold">{m.serie}</p> : null}
          <h2 className="text-[28px] text-wine">{m.titulo || 'Sem título'}</h2>
          <p className="m-0 italic">{m.passagem}</p>
          <p className="m-0 mt-1 flex flex-wrap items-center gap-1.5 text-[14px] text-mute">
            <span className="etiqueta">{ROTULO_SITUACAO[m.situacao]}</span>
            <span className="etiqueta inline-flex items-center gap-1">{m.visibilidade === 'publica' ? <IcoGlobo className="h-3.5 w-3.5" /> : <IcoCadeado className="h-3.5 w-3.5" />}{m.visibilidade === 'publica' ? 'Pública' : 'Privada'}</span>
            {m.autor_linha ? <span>{m.autor_linha}</span> : null}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {minha ? <a href={`#/mensagens/${m.id}/editar`} className="btn btn-mini no-underline">Editar</a> : null}
          <button type="button" className="btn btn-mini" onClick={() => setExportar(true)}>PDF / Compartilhar</button>
          {minha ? <button type="button" className="btn btn-mini btn-perigo" onClick={() => setApagar(true)}>Apagar</button> : null}
        </div>

        <AbasMensagem aba={aba} mudar={setAba} />
        <article className="cartao" style={{ fontSize: tam }}><VistaMensagem c={m.conteudo} aba={aba} fontes={fontes} /></article>

        {minha ? (
          <>
            <section className="cartao flex flex-col gap-3">
              <h3 className="text-lg">Situação e visibilidade</h3>
              <div className="flex gap-2" role="group" aria-label="Situação">
                {SITUACOES.map((s) => <button key={s} type="button" className="chip flex-1" aria-pressed={m.situacao === s} onClick={() => mudar({ situacao: s })}>{ROTULO_SITUACAO[s]}</button>)}
              </div>
              <div className="flex gap-2" role="group" aria-label="Visibilidade">
                <button type="button" className="chip flex-1" aria-pressed={m.visibilidade === 'privada'} onClick={() => mudar({ visibilidade: 'privada' })}>Privada</button>
                <button type="button" className="chip flex-1" aria-pressed={m.visibilidade === 'publica'} onClick={() => { mudar({ visibilidade: 'publica' }); avisar('Mensagem pública: todos os usuários podem ler'); }}>Pública</button>
              </div>
              <p className="ajuda m-0">{m.visibilidade === 'publica' ? 'Todos os usuários do Púlpito podem ler esta mensagem. Só você pode editar ou apagar. Suas orientações internas e os registros de pregação não aparecem para eles.' : 'Só você vê esta mensagem.'}</p>
            </section>

            <Pregacoes m={m} lista={pregs} igrejaPadrao={perfil.igreja} />

            {orient && Object.values(orient).some((v) => v && String(v).trim()) ? (
              <details className="cartao">
                <summary className="cursor-pointer font-semibold">Minhas orientações (só você vê)</summary>
                <dl className="m-0 mt-2 text-[15px]">
                  {([['contexto', 'Contexto'], ['escolha', 'Por que esta passagem'], ['dons', 'Dons espirituais'], ['descricao', 'Descrição'], ['comentarios', 'Comentários'], ['linha', 'Linha de desenvolvimento'], ['objetivos', 'Objetivos'], ['aplicacoes', 'Aplicações'], ['publico', 'Público'], ['ocasiao', 'Ocasião']] as const)
                    .filter(([k]) => orient[k]?.trim()).map(([k, r]) => (<div key={k} className="mb-2"><dt className="font-semibold">{r}</dt><dd className="m-0 whitespace-pre-wrap">{orient[k]}</dd></div>))}
                </dl>
              </details>
            ) : null}
          </>
        ) : null}
      </main>

      {apagar ? <Confirmar titulo="Apagar esta mensagem?" texto={`“${m.titulo || 'Sem título'}” será apagada de vez, com os registros de pregação. Não dá para desfazer.`} acao="Apagar" perigo
        onNao={() => setApagar(false)} onSim={() => { apagarMensagem(m.id); avisar('Mensagem apagada'); ir('/mensagens'); }} /> : null}
      {exportar ? <Exportar m={m} fechar={() => setExportar(false)} /> : null}
    </>
  );
}

function Pregacoes({ m, lista, igrejaPadrao }: { m: Mensagem; lista: Pregacao[]; igrejaPadrao: string }) {
  const { avisar } = useApp();
  const hoje = new Date().toLocaleDateString('sv-SE');
  const [data, setData] = useState(hoje);
  const [igreja, setIgreja] = useState(igrejaPadrao);
  const [ocasiao, setOcasiao] = useState<string>(OCASIOES[0]);

  function registrar(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    salvarPregacao({ id: novoId(), mensagem_id: m.id, autor_id: m.autor_id, data, igreja: igreja.trim(), ocasiao });
    if (m.situacao !== 'pregada') salvarMensagem({ ...m, situacao: 'pregada' });
    avisar('Pregação registrada');
  }
  return (
    <section className="cartao flex flex-col gap-3">
      <h3 className="text-lg">Registro de pregações</h3>
      {lista.length ? (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {lista.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-xl border border-line bg-soft px-3 py-2 text-[15px]">
              <span className="flex-1"><b>{dataBR(p.data)}</b>{p.igreja ? ` · ${p.igreja}` : ''}{p.ocasiao ? ` · ${p.ocasiao}` : ''}</span>
              <button type="button" className="btn btn-mini btn-perigo" onClick={() => apagarPregacao(p.id)} aria-label={`Remover pregação de ${dataBR(p.data)}`}>Remover</button>
            </li>
          ))}
        </ul>
      ) : <p className="m-0 text-mute">Nenhuma pregação registrada.</p>}
      <form onSubmit={registrar} className="grid gap-2 sm:grid-cols-3">
        <div><label className="rotulo" htmlFor="prData">Data</label><input id="prData" type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} required /></div>
        <div><label className="rotulo" htmlFor="prIgreja">Igreja</label><input id="prIgreja" className="campo" value={igreja} onChange={(e) => setIgreja(e.target.value)} maxLength={120} /></div>
        <div><label className="rotulo" htmlFor="prOc">Ocasião</label><select id="prOc" className="campo" value={ocasiao} onChange={(e) => setOcasiao(e.target.value)}>{OCASIOES.map((o) => <option key={o}>{o}</option>)}</select></div>
        <button type="submit" className="btn sm:col-span-3">+ Registrar pregação</button>
      </form>
    </section>
  );
}

function Exportar({ m, fechar }: { m: Mensagem; fechar: () => void }) {
  const { avisar } = useApp();
  const [ocupado, setOcupado] = useState(false);
  const opcoes: [string, Parte[]][] = [['Mensagem completa (as três partes)', ['topicos', 'resumida', 'completa']], ['Só os tópicos', ['topicos']], ['Só a mensagem resumida', ['resumida']], ['Só a mensagem completa', ['completa']]];

  async function pdf(partes: Parte[]) {
    setOcupado(true);
    try {
      const arquivo = await gerarPdf(m, partes);
      const r = await compartilharArquivo(arquivo, m.titulo || 'Mensagem');
      if (r === 'baixado') avisar('PDF baixado');
      if (r !== 'cancelado') fechar();
    } catch { avisar('Não foi possível gerar o PDF. Abra o app uma vez com internet e tente de novo.'); }
    finally { setOcupado(false); }
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(mensagemEmTexto(m, ['topicos', 'resumida', 'completa'])); avisar('Texto copiado'); fechar(); }
    catch { avisar('Não foi possível copiar'); }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/50 sm:place-items-center" role="dialog" aria-modal="true" aria-label="Exportar em PDF">
      <div className="cartao w-full max-w-md rounded-b-none sm:rounded-b-[18px]" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
        <h2 className="mb-1 text-xl">Exportar em PDF</h2>
        <p className="ajuda mb-3 mt-0">No celular abre o menu de compartilhar (WhatsApp, e-mail…). No computador, baixa o arquivo.</p>
        <div className={`flex flex-col gap-2 ${ocupado ? 'ocupado' : ''}`}>
          {opcoes.map(([rotulo, partes]) => <button key={rotulo} type="button" className="btn justify-start" onClick={() => pdf(partes)}>{rotulo}</button>)}
          <button type="button" className="btn justify-start" onClick={copiar}>Copiar o texto</button>
          <button type="button" className="btn btn-pri" onClick={fechar}>{ocupado ? 'Gerando o PDF…' : 'Fechar'}</button>
        </div>
      </div>
    </div>
  );
}
