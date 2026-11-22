'use client';
import { useMemo, useState } from 'react';
import { norm } from '@/lib/biblia';
import { ROTULO_SITUACAO, SITUACOES, type Mensagem } from '@/lib/tipos';
import { novaMensagem, salvarMensagem, useDados } from '@/lib/cliente/dados';
import { pref } from '@/lib/cliente/local';
import { Cabecalho, Carregando } from './Cabecalho';
import { ir, useApp } from './contexto';
import { IcoCadeado, IcoGlobo } from './Icones';

const dataBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

/** Lista de mensagens: índice, busca, filtro por série e por situação. */
export function Mensagens() {
  const { perfil } = useApp();
  const dados = useDados();
  const [quais, setQuais] = useState<'minhas' | 'publicas'>(() => pref.ler('lista-quais', 'minhas'));
  const [busca, setBusca] = useState('');
  const [serie, setSerie] = useState('');
  const [situacao, setSituacao] = useState('');

  const base = useMemo(() => dados.mensagens.filter((m) => (quais === 'minhas' ? m.autor_id === perfil.id : m.autor_id !== perfil.id && m.visibilidade === 'publica')), [dados.mensagens, quais, perfil.id]);
  const series = useMemo(() => [...new Set(base.map((m) => m.serie).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [base]);
  const lista = useMemo(() => {
    const q = norm(busca.trim());
    return base.filter((m) => {
      if (serie && m.serie !== serie) return false;
      if (situacao && m.situacao !== situacao) return false;
      if (!q) return true;
      const c = m.conteudo;
      return norm([m.titulo, m.passagem, m.serie, m.autor_linha, c.tema, c.topicos, c.resumida].join(' ')).includes(q);
    }).sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em));
  }, [base, busca, serie, situacao]);

  function criar() {
    const m = novaMensagem(perfil.id, { titulo: 'Nova mensagem' });
    salvarMensagem(m);
    ir(`/mensagens/${m.id}/editar`);
  }

  return (
    <>
      <Cabecalho titulo="Mensagens" sub={`${lista.length} ${lista.length === 1 ? 'mensagem' : 'mensagens'}`}>
        <button type="button" className="btn btn-mini border-gold bg-transparent text-white" onClick={criar}>+ Nova</button>
      </Cabecalho>
      <main className="mx-auto flex max-w-3xl flex-col gap-3 p-4">
        <div className="flex gap-2" role="group" aria-label="Quais mensagens">
          {(['minhas', 'publicas'] as const).map((q) => (
            <button key={q} type="button" className="chip flex-1" aria-pressed={quais === q} onClick={() => { setQuais(q); pref.gravar('lista-quais', q); setSerie(''); }}>{q === 'minhas' ? 'Minhas' : 'Públicas de outros'}</button>
          ))}
        </div>
        <input className="campo" type="search" placeholder="Buscar por título, passagem, tema…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar mensagens" />
        <div className="flex gap-2">
          <select className="campo" value={serie} onChange={(e) => setSerie(e.target.value)} aria-label="Filtrar por série">
            <option value="">Todas as séries</option>{series.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select className="campo" value={situacao} onChange={(e) => setSituacao(e.target.value)} aria-label="Filtrar por situação">
            <option value="">Todas as situações</option>{SITUACOES.map((s) => <option key={s} value={s}>{ROTULO_SITUACAO[s]}</option>)}
          </select>
        </div>
        {!dados.pronto ? <Carregando /> : !lista.length ? (
          <div className="cartao text-center">
            <p className="m-0 text-mute">{base.length ? 'Nenhuma mensagem com esses filtros.' : quais === 'minhas' ? 'Você ainda não tem mensagens.' : 'Ainda não há mensagens públicas de outros pregadores.'}</p>
            {quais === 'minhas' && !base.length ? <a href="#/gerar" className="btn btn-ia mt-3 no-underline">✦ Gerar a primeira mensagem</a> : null}
          </div>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {lista.map((m, i) => <Item key={m.id} m={m} n={i + 1} minha={m.autor_id === perfil.id} pendente={dados.fila.salvar.includes(m.id)} />)}
          </ol>
        )}
      </main>
    </>
  );
}

function Item({ m, n, minha, pendente }: { m: Mensagem; n: number; minha: boolean; pendente: boolean }) {
  return (
    <li>
      <a href={`#/mensagens/${m.id}`} className="cartao flex gap-3 no-underline">
        <span className="w-7 flex-none pt-0.5 text-right text-[15px] font-semibold text-gold">{n}</span>
        <span className="flex-1">
          {m.serie ? <span className="block text-[12.5px] font-semibold uppercase tracking-wide text-gold">{m.serie}</span> : null}
          <b className="block text-[18px] leading-tight" style={{ fontFamily: 'var(--font-titulo)' }}>{m.titulo || 'Sem título'}</b>
          <span className="block text-[14.5px] italic text-mute">{m.passagem || 'Sem passagem'}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="etiqueta">{ROTULO_SITUACAO[m.situacao]}</span>
            <span className="etiqueta inline-flex items-center gap-1">{m.visibilidade === 'publica' ? <IcoGlobo className="h-3.5 w-3.5" /> : <IcoCadeado className="h-3.5 w-3.5" />}{m.visibilidade === 'publica' ? 'Pública' : 'Privada'}</span>
            {pendente ? <span className="etiqueta">Aguardando envio</span> : null}
            <span className="text-[12.5px] text-mute">{minha ? dataBR(m.atualizado_em) : m.autor_linha || 'Autor não informado'}</span>
          </span>
        </span>
      </a>
    </li>
  );
}
