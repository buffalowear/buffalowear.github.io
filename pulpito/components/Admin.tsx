'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Fonte } from '@/lib/tipos';
import { chamar, ErroApi } from '@/lib/cliente/api';
import { Cabecalho, Carregando, Confirmar } from './Cabecalho';
import { useApp } from './contexto';

type Config = { doutrina: string; estilo: string; simbologia: string; instrucoes_mensagem: string; instrucoes_comentario: string; limite_mensagens_dia: number; limite_consultas_dia: number; modelo_mensagem: string; modelo_consulta: string };
type Usuario = { id: string; email: string | null; nome: string; cargo: string; igreja: string; cidade: string; papel: string; bloqueado: boolean; criado_em: string; hoje: { mensagens: number; consultas: number; tokens: number } };
type Apostila = { id: string; nome: string; trechos: number; criado_em: string };
const ABAS = [['doutrina', 'Doutrina e prompts'], ['fontes', 'Fontes'], ['limites', 'Limites e modelo'], ['usuarios', 'Usuários'], ['apostilas', 'Apostilas']] as const;
const NOME_MODELO: Record<string, string> = { 'claude-opus-5-5': 'Claude Opus 5.5 — melhor qualidade (mais caro)', 'claude-sonnet-5-5': 'Claude Sonnet 5.5 — intermediário (cerca de metade do custo)', 'claude-haiku-5-5': 'Claude Haiku 5.5 — mais simples (bem mais barato)' };

/** Área do administrador. As rotas do servidor conferem de novo se quem chama é admin. */
export function Admin() {
  const { avisar, online } = useApp();
  const [aba, setAba] = useState<(typeof ABAS)[number][0]>('doutrina');
  const falhou = useCallback((e: unknown) => avisar(e instanceof ErroApi ? e.message : 'Não foi possível concluir'), [avisar]);
  return (
    <>
      <Cabecalho titulo="Administrador" sub="Só você vê esta área" voltar="/perfil" />
      <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Seções do administrador">
          {ABAS.map(([k, r]) => <button key={k} type="button" aria-pressed={aba === k} className="chip" onClick={() => setAba(k)}>{r}</button>)}
        </div>
        {!online ? <p className="aviso m-0">Sem internet: a área do administrador precisa de conexão.</p>
          : aba === 'doutrina' ? <Textos falhou={falhou} />
          : aba === 'fontes' ? <Fontes falhou={falhou} />
          : aba === 'limites' ? <Limites falhou={falhou} />
          : aba === 'usuarios' ? <Usuarios falhou={falhou} />
          : <Apostilas falhou={falhou} />}
      </main>
    </>
  );
}

type P = { falhou: (e: unknown) => void };

function useConfig(falhou: P['falhou']) {
  const [dados, setDados] = useState<{ config: Config; padrao: Config; modelos: string[] } | null>(null);
  useEffect(() => { chamar<{ config: Config; padrao: Config; modelos: string[] }>('/api/admin/config').then(setDados).catch(falhou); }, [falhou]);
  return [dados, setDados] as const;
}

function Textos({ falhou }: P) {
  const { avisar } = useApp();
  const [dados, setDados] = useConfig(falhou);
  const [v, setV] = useState<Config | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { if (dados && !v) setV(dados.config); }, [dados, v]);
  if (!dados || !v) return <Carregando />;
  const campos: [keyof Config, string, string, number][] = [
    ['doutrina', 'Linha doutrinária', 'Vale para mensagens e comentários. É a base de tudo o que o assistente escreve.', 10],
    ['estilo', 'Estilo das mensagens', 'Estrutura, vocabulário, tom e cuidados das mensagens.', 14],
    ['simbologia', 'Simbologia', 'Tabela de símbolos e tipos usada quando o texto traz esses elementos.', 14],
    ['instrucoes_mensagem', 'Instruções extras para as mensagens', 'Opcional. É acrescentado ao final das regras da mensagem.', 4],
    ['instrucoes_comentario', 'Instruções extras para os comentários de versículo', 'Opcional. Os comentários nunca usam as apostilas.', 4],
  ];
  async function salvar() {
    setOcupado(true);
    try {
      const r = await chamar<{ config: Config }>('/api/admin/config', { metodo: 'PUT', corpo: { doutrina: v!.doutrina, estilo: v!.estilo, simbologia: v!.simbologia, instrucoes_mensagem: v!.instrucoes_mensagem, instrucoes_comentario: v!.instrucoes_comentario } });
      setDados({ ...dados!, config: r.config }); setV(r.config); avisar('Textos salvos. Valem a partir da próxima geração.');
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  }
  return (
    <section className="cartao flex flex-col gap-4">
      <p className="aviso m-0">Estes textos ficam só no servidor: os usuários não conseguem ver nem alterar. O formato da resposta (as três partes, as citações e as notas por fonte) é fixo no programa.</p>
      {campos.map(([k, rotulo, ajuda, linhas]) => (
        <div key={k}>
          <label className="rotulo" htmlFor={`cfg-${k}`}>{rotulo}</label>
          <textarea id={`cfg-${k}`} className="campo text-[14.5px]" rows={linhas} value={String(v[k])} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          <p className="ajuda">{ajuda} {dados.padrao[k] ? <button type="button" className="underline" onClick={() => setV({ ...v, [k]: dados.padrao[k] })}>Restaurar o texto original</button> : null}</p>
        </div>
      ))}
      <button type="button" className="btn btn-pri" disabled={ocupado} onClick={salvar}>{ocupado ? 'Salvando…' : 'Salvar textos'}</button>
    </section>
  );
}

function Limites({ falhou }: P) {
  const { avisar } = useApp();
  const [dados, setDados] = useConfig(falhou);
  const [v, setV] = useState<Config | null>(null);
  useEffect(() => { if (dados && !v) setV(dados.config); }, [dados, v]);
  if (!dados || !v) return <Carregando />;
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await chamar<{ config: Config }>('/api/admin/config', { metodo: 'PUT', corpo: { limite_mensagens_dia: v!.limite_mensagens_dia, limite_consultas_dia: v!.limite_consultas_dia, modelo_mensagem: v!.modelo_mensagem, modelo_consulta: v!.modelo_consulta } });
      setDados({ ...dados!, config: r.config }); setV(r.config); avisar('Limites salvos');
    } catch (err) { falhou(err); }
  }
  return (
    <form onSubmit={salvar} className="cartao flex flex-col gap-3">
      <p className="aviso m-0">O limite diário é o que protege o seu custo com a IA. Cada mensagem completa custa bem mais do que um comentário de versículo. O administrador não tem limite.</p>
      <div><label className="rotulo" htmlFor="lMsg">Mensagens completas por usuário por dia</label><input id="lMsg" type="number" min={0} max={1000} className="campo" value={v.limite_mensagens_dia} onChange={(e) => setV({ ...v, limite_mensagens_dia: Number(e.target.value) })} /></div>
      <div><label className="rotulo" htmlFor="lCon">Consultas por usuário por dia</label><input id="lCon" type="number" min={0} max={1000} className="campo" value={v.limite_consultas_dia} onChange={(e) => setV({ ...v, limite_consultas_dia: Number(e.target.value) })} /><p className="ajuda">Consultas = comentários de versículo, sugestões de passagens e buscas pelo contexto. Comentário já gerado por alguém não conta de novo.</p></div>
      <div><label className="rotulo" htmlFor="mMsg">Modelo de IA para as mensagens</label><select id="mMsg" className="campo" value={v.modelo_mensagem} onChange={(e) => setV({ ...v, modelo_mensagem: e.target.value })}>{dados.modelos.map((m) => <option key={m} value={m}>{NOME_MODELO[m] || m}</option>)}</select></div>
      <div><label className="rotulo" htmlFor="mCon">Modelo de IA para as consultas</label><select id="mCon" className="campo" value={v.modelo_consulta} onChange={(e) => setV({ ...v, modelo_consulta: e.target.value })}>{dados.modelos.map((m) => <option key={m} value={m}>{NOME_MODELO[m] || m}</option>)}</select></div>
      <button type="submit" className="btn btn-pri">Salvar limites e modelos</button>
    </form>
  );
}

const fonteNova = (): Fonte => ({ chave: '', curto: '', nome: '', cor: '#4a1626', linha: '', guia: '', ordem: 99, ativa: true });

function Fontes({ falhou }: P) {
  const { avisar } = useApp();
  const [fontes, setFontes] = useState<Fonte[] | null>(null);
  const [ed, setEd] = useState<{ f: Fonte; nova: boolean } | null>(null);
  const [apagar, setApagar] = useState<Fonte | null>(null);
  const carregar = useCallback(() => chamar<{ fontes: Fonte[] }>('/api/admin/fontes').then((r) => setFontes(r.fontes)).catch(falhou), [falhou]);
  useEffect(() => { void carregar(); }, [carregar]);
  if (!fontes) return <Carregando />;
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    try { await chamar('/api/admin/fontes', { metodo: 'PUT', corpo: ed!.f }); setEd(null); avisar('Fonte salva'); await carregar(); } catch (err) { falhou(err); }
  }
  if (ed) {
    const f = ed.f, mud = (p: Partial<Fonte>) => setEd({ ...ed, f: { ...f, ...p } });
    return (
      <form onSubmit={salvar} className="cartao flex flex-col gap-3">
        <h2 className="text-xl">{ed.nova ? 'Nova fonte' : f.nome}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="rotulo" htmlFor="fCh">Chave</label><input id="fCh" className="campo" value={f.chave} onChange={(e) => mud({ chave: e.target.value })} disabled={!ed.nova} required pattern="[a-z0-9\-]+" placeholder="ex.: moody" /><p className="ajuda">Identificador interno, só letras minúsculas. Não muda depois.</p></div>
          <div><label className="rotulo" htmlFor="fCu">Nome curto</label><input id="fCu" className="campo" value={f.curto} onChange={(e) => mud({ curto: e.target.value })} required maxLength={30} /><p className="ajuda">Aparece entre colchetes nos comentários.</p></div>
        </div>
        <div><label className="rotulo" htmlFor="fNo">Nome completo</label><input id="fNo" className="campo" value={f.nome} onChange={(e) => mud({ nome: e.target.value })} required maxLength={120} /></div>
        <div><label className="rotulo" htmlFor="fLi">Linha de interpretação</label><textarea id="fLi" className="campo" rows={4} value={f.linha} onChange={(e) => mud({ linha: e.target.value })} /></div>
        <div><label className="rotulo" htmlFor="fGu">Como aprofundar (usado nos comentários completos)</label><textarea id="fGu" className="campo" rows={4} value={f.guia} onChange={(e) => mud({ guia: e.target.value })} /></div>
        <div className="grid grid-cols-3 gap-3">
          <div><label className="rotulo" htmlFor="fCo">Cor</label><input id="fCo" type="color" className="campo p-1" value={f.cor} onChange={(e) => mud({ cor: e.target.value })} /></div>
          <div><label className="rotulo" htmlFor="fOr">Ordem</label><input id="fOr" type="number" className="campo" value={f.ordem} onChange={(e) => mud({ ordem: Number(e.target.value) })} /></div>
          <label className="flex items-end gap-2 pb-3 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={f.ativa} onChange={(e) => mud({ ativa: e.target.checked })} />Em uso</label>
        </div>
        <div className="flex gap-2"><button type="button" className="btn flex-1" onClick={() => setEd(null)}>Cancelar</button><button type="submit" className="btn btn-pri flex-1">Salvar fonte</button></div>
      </form>
    );
  }
  return (
    <section className="flex flex-col gap-2">
      <button type="button" className="btn" onClick={() => setEd({ f: fonteNova(), nova: true })}>+ Nova fonte</button>
      {fontes.map((f) => (
        <div key={f.chave} className="cartao flex items-center gap-3" style={{ borderLeft: `6px solid ${f.cor}`, opacity: f.ativa ? 1 : 0.55 }}>
          <span className="flex-1"><b className="block">{f.nome}</b><span className="text-[13.5px] text-mute">[{f.curto}]{f.ativa ? '' : ' · fora de uso'}</span></span>
          <button type="button" className="btn btn-mini" onClick={() => setEd({ f, nova: false })}>Editar</button>
          <button type="button" className="btn btn-mini btn-perigo" onClick={() => setApagar(f)}>Apagar</button>
        </div>
      ))}
      {apagar ? <Confirmar titulo="Apagar esta fonte?" texto={`“${apagar.nome}” deixará de ser usada nas próximas gerações. Para só pausar, edite e desmarque “Em uso”.`} acao="Apagar" perigo onNao={() => setApagar(null)}
        onSim={async () => { try { await chamar(`/api/admin/fontes?chave=${encodeURIComponent(apagar.chave)}`, { metodo: 'DELETE' }); await carregar(); } catch (e) { falhou(e); } setApagar(null); }} /> : null}
    </section>
  );
}

function Usuarios({ falhou }: P) {
  const { avisar, perfil } = useApp();
  const [lista, setLista] = useState<Usuario[] | null>(null);
  const [busca, setBusca] = useState('');
  const carregar = useCallback(() => chamar<{ usuarios: Usuario[] }>('/api/admin/usuarios').then((r) => setLista(r.usuarios)).catch(falhou), [falhou]);
  useEffect(() => { void carregar(); }, [carregar]);
  if (!lista) return <Carregando />;
  async function alternar(u: Usuario) {
    try { await chamar('/api/admin/usuarios', { metodo: 'PATCH', corpo: { id: u.id, bloqueado: !u.bloqueado } }); avisar(u.bloqueado ? 'Usuário liberado' : 'Usuário bloqueado'); await carregar(); } catch (e) { falhou(e); }
  }
  const q = busca.trim().toLowerCase();
  const filtrada = q ? lista.filter((u) => [u.nome, u.email, u.igreja, u.cidade].join(' ').toLowerCase().includes(q)) : lista;
  const tokens = lista.reduce((s, u) => s + u.hoje.tokens, 0);
  return (
    <section className="flex flex-col gap-2">
      <p className="m-0 text-[15px]"><b>{lista.length}</b> {lista.length === 1 ? 'usuário' : 'usuários'} · consumo de hoje: <b>{tokens.toLocaleString('pt-BR')}</b> tokens (unidade de cobrança da IA)</p>
      <input className="campo" type="search" placeholder="Buscar por nome, e-mail, igreja…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar usuário" />
      {filtrada.map((u) => (
        <div key={u.id} className="cartao flex flex-wrap items-center gap-3">
          <span className="flex-1 basis-56">
            <b className="block">{u.nome || '(sem nome)'} {u.papel === 'admin' ? <span className="etiqueta">Admin</span> : null} {u.bloqueado ? <span className="etiqueta" style={{ color: 'var(--red)' }}>Bloqueado</span> : null}</b>
            <span className="block text-[14px] text-mute">{u.email}</span>
            <span className="block text-[14px] text-mute">{[u.cargo, u.igreja, u.cidade].filter(Boolean).join(' · ')}</span>
            <span className="block text-[13.5px]">Hoje: {u.hoje.mensagens} mensagens · {u.hoje.consultas} consultas · {u.hoje.tokens.toLocaleString('pt-BR')} tokens</span>
          </span>
          {u.id !== perfil.id ? <button type="button" className={`btn btn-mini ${u.bloqueado ? '' : 'btn-perigo'}`} onClick={() => alternar(u)}>{u.bloqueado ? 'Liberar' : 'Bloquear'}</button> : null}
        </div>
      ))}
    </section>
  );
}

function Apostilas({ falhou }: P) {
  const { avisar } = useApp();
  const [lista, setLista] = useState<Apostila[] | null>(null);
  const [enviando, setEnviando] = useState('');
  const [apagar, setApagar] = useState<Apostila | null>(null);
  const carregar = useCallback(() => chamar<{ apostilas: Apostila[] }>('/api/admin/apostilas').then((r) => setLista(r.apostilas)).catch(falhou), [falhou]);
  useEffect(() => { void carregar(); }, [carregar]);
  async function enviar(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivos = [...(e.target.files || [])];
    e.target.value = '';
    for (const a of arquivos) {
      setEnviando(a.name);
      try {
        const form = new FormData(); form.append('arquivo', a);
        const r = await chamar<{ apostila: { trechos: number } }>('/api/admin/apostilas', { form });
        avisar(`${a.name}: ${r.apostila.trechos} trechos indexados`);
      } catch (err) { falhou(err); }
    }
    setEnviando(''); await carregar();
  }
  if (!lista) return <Carregando />;
  return (
    <section className="flex flex-col gap-3">
      <div className="cartao flex flex-col gap-2">
        <p className="aviso m-0">As apostilas são usadas só pelo servidor, como referência de estilo e conteúdo na geração de mensagens. Os usuários não as veem, e os comentários da Bíblia nunca as usam. Os trechos mais relevantes de cada pedido são enviados ao serviço de IA.</p>
        <label className="btn btn-pri cursor-pointer">{enviando ? `Lendo ${enviando}…` : 'Enviar apostilas (PDF, DOCX ou TXT)'}<input type="file" accept=".pdf,.docx,.txt" multiple hidden onChange={enviar} disabled={!!enviando} /></label>
        <p className="ajuda m-0">Até 4 MB por arquivo. Para arquivos maiores ou muitos de uma vez, use o comando <code>npm run apostilas</code> no computador (veja o README). PDF escaneado (só imagem) não tem texto para ler.</p>
      </div>
      {lista.length ? lista.map((a) => (
        <div key={a.id} className="cartao flex items-center gap-3">
          <span className="flex-1"><b className="block">{a.nome}</b><span className="text-[13.5px] text-mute">{a.trechos} trechos · {new Date(a.criado_em).toLocaleDateString('pt-BR')}</span></span>
          <button type="button" className="btn btn-mini btn-perigo" onClick={() => setApagar(a)}>Apagar</button>
        </div>
      )) : <p className="m-0 text-center text-mute">Nenhuma apostila no acervo.</p>}
      {apagar ? <Confirmar titulo="Apagar esta apostila?" texto={`“${apagar.nome}” e seus ${apagar.trechos} trechos saem do acervo.`} acao="Apagar" perigo onNao={() => setApagar(null)}
        onSim={async () => { try { await chamar(`/api/admin/apostilas?id=${apagar.id}`, { metodo: 'DELETE' }); await carregar(); } catch (e) { falhou(e); } setApagar(null); }} /> : null}
    </section>
  );
}
