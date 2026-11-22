'use client';
import { useEffect, useRef, useState } from 'react';
import { TIPOS_SERMAO, type Conteudo, type Mensagem } from '@/lib/tipos';
import { salvarMensagem, useDados } from '@/lib/cliente/dados';
import { useFontes } from '@/lib/cliente/fontes';
import { Cabecalho, Carregando } from './Cabecalho';
import { ir, useApp } from './contexto';

function Area({ id, rotulo, valor, mudar, linhas = 5, ajuda }: { id: string; rotulo: string; valor: string; mudar: (v: string) => void; linhas?: number; ajuda?: string }) {
  return (<div><label className="rotulo" htmlFor={id}>{rotulo}</label><textarea id={id} className="campo" rows={linhas} value={valor} onChange={(e) => mudar(e.target.value)} />{ajuda ? <p className="ajuda">{ajuda}</p> : null}</div>);
}

/** Edição de uma mensagem. Salva sozinho alguns instantes depois de cada alteração (também sem internet). */
export function Editor({ id }: { id: string }) {
  const { perfil, avisar } = useApp();
  const dados = useDados();
  const fontes = useFontes();
  const original = dados.mensagens.find((x) => x.id === id);
  const [m, setM] = useState<Mensagem | null>(null);
  const [estado, setEstado] = useState<'salvo' | 'editando'>('salvo');
  const tempo = useRef<ReturnType<typeof setTimeout> | null>(null);
  const atual = useRef<Mensagem | null>(null);

  useEffect(() => { if (original && !atual.current) { setM(original); atual.current = original; } }, [original]);
  // ao sair da tela, grava o que estiver pendente
  useEffect(() => () => { if (tempo.current) { clearTimeout(tempo.current); if (atual.current) salvarMensagem(atual.current); } }, []);

  if (!dados.pronto) return <Carregando />;
  if (!m || !original || original.autor_id !== perfil.id)
    return (<><Cabecalho titulo="Editar" voltar="/mensagens" /><p className="p-8 text-center text-mute">{original ? 'Só o autor pode editar esta mensagem.' : 'Mensagem não encontrada.'}</p></>);

  const mudar = (parte: Partial<Mensagem>) => {
    const nova = { ...m, ...parte };
    setM(nova); atual.current = nova; setEstado('editando');
    if (tempo.current) clearTimeout(tempo.current);
    tempo.current = setTimeout(() => { tempo.current = null; salvarMensagem(nova); setEstado('salvo'); }, 900);
  };
  const c = m.conteudo;
  const mc = (parte: Partial<Conteudo>) => mudar({ conteudo: { ...c, ...parte } });
  const concluir = () => { if (tempo.current) { clearTimeout(tempo.current); tempo.current = null; } salvarMensagem(m); avisar('Mensagem salva'); ir(`/mensagens/${m.id}`); };

  return (
    <>
      <Cabecalho titulo="Editar mensagem" sub={estado === 'salvo' ? 'Alterações salvas' : 'Salvando…'} voltar={`/mensagens/${m.id}`}>
        <button type="button" className="btn btn-mini border-gold bg-transparent text-white" onClick={concluir}>Concluir</button>
      </Cabecalho>
      <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
        <section className="cartao flex flex-col gap-3">
          <div><label className="rotulo" htmlFor="eTitulo">Título</label><input id="eTitulo" className="campo" value={m.titulo} onChange={(e) => mudar({ titulo: e.target.value })} maxLength={200} /></div>
          <div><label className="rotulo" htmlFor="ePass">Passagem</label><input id="ePass" className="campo" value={m.passagem} onChange={(e) => mudar({ passagem: e.target.value })} maxLength={80} placeholder="João 3:1-16" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="rotulo" htmlFor="eSerie">Série</label><input id="eSerie" className="campo" value={m.serie} onChange={(e) => mudar({ serie: e.target.value })} maxLength={120} /></div>
            <div><label className="rotulo" htmlFor="eTipo">Tipo de sermão</label><select id="eTipo" className="campo" value={m.tipo} onChange={(e) => mudar({ tipo: e.target.value })}>{TIPOS_SERMAO.map((t) => <option key={t}>{t}</option>)}</select></div>
          </div>
        </section>

        <section className="cartao flex flex-col gap-3">
          <h2 className="text-xl">1. Tópicos</h2>
          <Area id="eTop" rotulo="Tópicos para o púlpito" valor={c.topicos} mudar={(v) => mc({ topicos: v })} linhas={8} ajuda="Um tópico por linha." />
        </section>
        <section className="cartao flex flex-col gap-3">
          <h2 className="text-xl">2. Mensagem resumida</h2>
          <Area id="eRes" rotulo="Para leitura breve antes de pregar" valor={c.resumida} mudar={(v) => mc({ resumida: v })} linhas={10} />
        </section>
        <section className="cartao flex flex-col gap-3">
          <h2 className="text-xl">3. Mensagem completa</h2>
          <Area id="eLei" rotulo="Leitura bíblica" valor={c.leitura} mudar={(v) => mc({ leitura: v })} linhas={6} />
          <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={c.incluirRelato} onChange={(e) => mc({ incluirRelato: e.target.checked })} />Incluir o relato (a história do texto)</label>
          {c.incluirRelato ? <Area id="eRel" rotulo="Relato" valor={c.relato} mudar={(v) => mc({ relato: v })} linhas={8} /> : null}
          <Area id="eTema" rotulo="Tema" valor={c.tema} mudar={(v) => mc({ tema: v })} linhas={2} />
          <Area id="eIntro" rotulo="Introdução" valor={c.intro} mudar={(v) => mc({ intro: v })} linhas={6} />
          {c.pontos.map((p, i) => (
            <fieldset key={i} className="m-0 flex flex-col gap-2 rounded-xl border border-line p-3">
              <legend className="px-1 text-[14px] font-semibold">Ponto {i + 1}</legend>
              <input className="campo" aria-label={`Título do ponto ${i + 1}`} value={p.titulo} placeholder="Título do ponto" onChange={(e) => mc({ pontos: c.pontos.map((x, k) => (k === i ? { ...x, titulo: e.target.value } : x)) })} />
              <textarea className="campo" rows={8} aria-label={`Texto do ponto ${i + 1}`} value={p.texto} onChange={(e) => mc({ pontos: c.pontos.map((x, k) => (k === i ? { ...x, texto: e.target.value } : x)) })} />
              <button type="button" className="btn btn-mini btn-perigo self-start" onClick={() => mc({ pontos: c.pontos.filter((_, k) => k !== i) })}>Remover ponto</button>
            </fieldset>
          ))}
          <button type="button" className="btn" onClick={() => mc({ pontos: [...c.pontos, { titulo: '', texto: '' }] })}>+ Adicionar ponto</button>
          <Area id="eApl" rotulo="Aplicação" valor={c.aplicacao} mudar={(v) => mc({ aplicacao: v })} linhas={6} />
          <Area id="eProf" rotulo="Aplicação profética" valor={c.profetica} mudar={(v) => mc({ profetica: v })} linhas={6} />
          <Area id="eConc" rotulo="Conclusão" valor={c.conclusao} mudar={(v) => mc({ conclusao: v })} linhas={6} />
        </section>

        {fontes.length ? (
          <details className="cartao">
            <summary className="cursor-pointer text-lg font-semibold">Notas por fonte de estudo</summary>
            <div className="mt-3 flex flex-col gap-3">
              {fontes.filter((f) => f.ativa || c.notas[f.chave]).map((f) => (
                <div key={f.chave}><label className="rotulo" htmlFor={`n-${f.chave}`} style={{ color: f.cor }}>{f.nome}</label>
                  <textarea id={`n-${f.chave}`} className="campo" rows={3} value={c.notas[f.chave] || ''} onChange={(e) => mc({ notas: { ...c.notas, [f.chave]: e.target.value } })} /></div>
              ))}
            </div>
          </details>
        ) : null}
        <button type="button" className="btn btn-pri" onClick={concluir}>Concluir edição</button>
      </main>
    </>
  );
}
