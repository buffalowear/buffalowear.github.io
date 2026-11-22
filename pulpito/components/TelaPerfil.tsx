'use client';
import { useEffect, useState } from 'react';
import { chamar } from '@/lib/cliente/api';
import { pendentes, sincronizar, useDados } from '@/lib/cliente/dados';
import { supa } from '@/lib/cliente/supabase';
import { Cabecalho, Confirmar } from './Cabecalho';
import { useApp } from './contexto';
import { CamposPerfil } from './Entrar';
import { IcoAdmin, IcoSair } from './Icones';

type Uso = { mensagens: number; consultas: number; limiteMensagens: number; limiteConsultas: number; semLimite: boolean; iaPronta: boolean };

export function TelaPerfil() {
  const { perfil, atualizarPerfil, avisar, online, sair } = useApp();
  const dados = useDados();
  const [v, setV] = useState({ nome: perfil.nome, cargo: perfil.cargo, igreja: perfil.igreja, cidade: perfil.cidade, versao: perfil.versao });
  const [uso, setUso] = useState<Uso | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const fila = pendentes(dados);

  useEffect(() => { if (online) chamar<Uso>('/api/uso').then(setUso).catch(() => {}); }, [online]);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!online) { avisar('Sem internet: o perfil só pode ser alterado com conexão.'); return; }
    setOcupado(true);
    const mudancas = { ...v, nome: v.nome.trim() };
    const { error } = await supa().from('perfis').update(mudancas).eq('id', perfil.id);
    setOcupado(false);
    if (error) { avisar('Não foi possível salvar.'); return; }
    atualizarPerfil({ ...perfil, ...mudancas });
    avisar('Perfil salvo');
  }

  return (
    <>
      <Cabecalho titulo="Perfil" sub={perfil.email || undefined} />
      <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
        <form onSubmit={salvar} className="cartao flex flex-col gap-3">
          <h2 className="text-xl">Meus dados</h2>
          <CamposPerfil valor={v} mudar={(m) => setV({ ...v, ...m } as typeof v)} />
          <button type="submit" className="btn btn-pri" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar perfil'}</button>
        </form>

        <section className="cartao">
          <h2 className="mb-2 text-xl">Assistente — uso de hoje</h2>
          {!online ? <p className="m-0 text-mute">Sem internet.</p> : !uso ? <p className="m-0 text-mute">Carregando…</p> : (
            <>
              {!uso.iaPronta ? <p className="aviso mb-2">O assistente ainda não foi configurado pelo administrador.</p> : null}
              <p className="m-0">Mensagens geradas: <b>{uso.mensagens}</b>{uso.semLimite ? ' (sem limite — administrador)' : ` de ${uso.limiteMensagens}`}</p>
              <p className="m-0">Consultas (comentários, sugestões, buscas): <b>{uso.consultas}</b>{uso.semLimite ? '' : ` de ${uso.limiteConsultas}`}</p>
              <p className="ajuda">O limite é diário e volta a zero à meia-noite (horário de Brasília).</p>
            </>
          )}
        </section>

        <section className="cartao">
          <h2 className="mb-2 text-xl">Instalar no celular</h2>
          <p className="m-0 text-[15px]"><b>Android (Chrome):</b> toque nos três pontinhos ⋮ e em “Adicionar à tela inicial” (ou “Instalar app”).</p>
          <p className="m-0 mt-1 text-[15px]"><b>iPhone (Safari):</b> toque em Compartilhar e depois em “Adicionar à Tela de Início”.</p>
          <p className="ajuda">Depois de instalado e aberto uma vez com internet, a Bíblia e as suas mensagens ficam disponíveis sem conexão.</p>
        </section>

        <section className="cartao">
          <h2 className="mb-2 text-xl">Sincronização</h2>
          <p className="m-0 text-[15px]">{fila ? `${fila} ${fila === 1 ? 'alteração aguarda' : 'alterações aguardam'} envio.` : 'Tudo sincronizado.'}{dados.ultimoErro ? ` ${dados.ultimoErro}` : ''}</p>
          <button type="button" className="btn btn-mini mt-2" disabled={!online || dados.sincronizando} onClick={() => sincronizar().then(() => avisar('Sincronizado'))}>{dados.sincronizando ? 'Sincronizando…' : 'Sincronizar agora'}</button>
        </section>

        {perfil.papel === 'admin' ? (
          <a href="#/admin" className="cartao flex items-center gap-3 no-underline"><IcoAdmin className="h-6 w-6 text-wine" /><span><b className="block">Área do administrador</b><span className="text-[14.5px] text-mute">Doutrina, prompts, fontes, limites, usuários e apostilas</span></span></a>
        ) : null}

        <p className="m-0 text-center text-[14px] text-mute"><a className="underline" href="#/privacidade">Política de privacidade</a> · Texto bíblico: Bíblia Livre (CC BY 4.0)</p>

        {/* Acesso à conta: fica no fim do menu */}
        <section className="cartao">
          <h2 className="mb-1 text-xl">Conta</h2>
          <p className="m-0 text-[15px]">Você entrou como <b>{perfil.email || perfil.nome}</b>.</p>
          <p className="ajuda">Ao sair, suas mensagens continuam guardadas na sua conta e voltam quando você entrar de novo, em qualquer aparelho. A cópia para uso sem internet deste aparelho deixa de ficar acessível até o próximo login.{fila ? ' Atenção: há alterações ainda não enviadas — conecte-se e sincronize antes de sair para não perdê-las.' : ''}</p>
          <button type="button" className="btn btn-perigo mt-2" onClick={() => setConfirmarSaida(true)}><IcoSair className="h-5 w-5" />Sair da conta</button>
        </section>
      </main>
      {confirmarSaida ? (
        <Confirmar titulo="Sair da conta?" acao="Sair" perigo
          texto={fila ? `Há ${fila} alterações não enviadas que podem se perder. Deseja sair mesmo assim?` : 'Você precisará entrar de novo para ver suas mensagens.'}
          onNao={() => setConfirmarSaida(false)} onSim={() => void sair()} />
      ) : null}
    </>
  );
}
