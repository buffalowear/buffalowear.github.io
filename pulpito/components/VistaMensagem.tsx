'use client';
import type { Conteudo, Fonte } from '@/lib/tipos';

export type AbaMsg = 'topicos' | 'resumida' | 'completa' | 'notas';

const Par = ({ texto }: { texto: string }) => <>{String(texto || '').split(/\n+/).filter((s) => s.trim()).map((p, i) => <p key={i}>{p}</p>)}</>;

/** Mostra uma das partes da mensagem, com texto justificado. */
export function VistaMensagem({ c, aba, fontes }: { c: Conteudo; aba: AbaMsg; fontes: Fonte[] }) {
  if (aba === 'topicos')
    return c.topicos ? <ul className="leitura m-0 flex list-disc flex-col gap-2 pl-6">{c.topicos.split('\n').filter(Boolean).map((t, i) => <li key={i} className="justo">{t}</li>)}</ul> : <Vazio />;
  if (aba === 'resumida') return c.resumida ? <div className="leitura"><Par texto={c.resumida} /></div> : <Vazio />;
  if (aba === 'notas') {
    const chaves = Object.keys(c.notas || {}).filter((k) => c.notas[k]?.trim());
    if (!chaves.length) return <Vazio />;
    const ordem = fontes.map((f) => f.chave);
    chaves.sort((a, b) => (ordem.indexOf(a) + 1 || 99) - (ordem.indexOf(b) + 1 || 99));
    return (
      <div className="flex flex-col gap-3">
        {chaves.map((k) => {
          const f = fontes.find((x) => x.chave === k);
          return (
            <section key={k} className="rounded-xl border border-line bg-paper p-3" style={{ borderLeft: `5px solid ${f?.cor || '#4a1626'}` }}>
              <h3 className="mb-1 text-[16px]">{f?.nome || k}</h3>
              <ul className="m-0 list-disc pl-5 text-[15px]">{c.notas[k].split('\n').filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}</ul>
            </section>
          );
        })}
        <p className="ajuda">Notas escritas pelo assistente na linha de estudo de cada obra — não são as notas impressas. Confira no seu exemplar.</p>
      </div>
    );
  }
  const tem = c.leitura || c.relato || c.tema || c.intro || c.pontos.length || c.aplicacao || c.profetica || c.conclusao;
  if (!tem) return <Vazio />;
  return (
    <div className="leitura">
      {c.leitura ? <><h3>Leitura bíblica</h3><div className="italic">{c.leitura.split('\n').filter(Boolean).map((l, i) => <p key={i} style={{ marginBottom: '.3em' }}>{l}</p>)}</div></> : null}
      {c.incluirRelato && c.relato ? <><h3>Relato</h3><Par texto={c.relato} /></> : null}
      {c.tema ? <><h3>Tema</h3><p className="border-l-4 border-gold pl-4 italic">{c.tema}</p></> : null}
      {c.intro ? <><h3>Introdução</h3><Par texto={c.intro} /></> : null}
      {c.pontos.map((p, i) => <section key={i}><h3>{i + 1}. {p.titulo}</h3><Par texto={p.texto} /></section>)}
      {c.aplicacao ? <><h3>Aplicação</h3><Par texto={c.aplicacao} /></> : null}
      {c.profetica ? <><h3>Aplicação profética</h3><Par texto={c.profetica} /></> : null}
      {c.conclusao ? <><h3>Conclusão</h3><Par texto={c.conclusao} /></> : null}
    </div>
  );
}
const Vazio = () => <p className="m-0 text-mute">Esta parte ainda está vazia.</p>;

export function AbasMensagem({ aba, mudar }: { aba: AbaMsg; mudar: (a: AbaMsg) => void }) {
  const itens: [AbaMsg, string][] = [['topicos', 'Tópicos'], ['resumida', 'Resumida'], ['completa', 'Completa'], ['notas', 'Notas']];
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Partes da mensagem">
      {itens.map(([k, r]) => <button key={k} type="button" aria-pressed={aba === k} className="chip flex-1" onClick={() => mudar(k)}>{r}</button>)}
    </div>
  );
}
