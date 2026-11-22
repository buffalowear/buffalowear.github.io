'use client';
import { pendentes, useDados } from '@/lib/cliente/dados';
import { useApp } from './contexto';
import { IcoAdmin, IcoBiblia, IcoGerar, IcoMensagens, IcoPerfil } from './Icones';

function saudacao(h: number) { return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }

/** Página inicial: saudação com a data e os atalhos dos módulos. */
export function Inicio() {
  const { perfil } = useApp();
  const dados = useDados();
  const agora = new Date();
  const data = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const primeiro = perfil.nome.trim().split(/\s+/)[0];
  const minhas = dados.mensagens.filter((m) => m.autor_id === perfil.id).length;
  const fila = pendentes(dados);
  const atalhos = [
    { href: '#/gerar', titulo: 'Gerar mensagem', texto: 'A partir de uma passagem ou de um contexto', Ico: IcoGerar, destaque: true },
    { href: '#/mensagens', titulo: 'Mensagens', texto: minhas ? `${minhas} ${minhas === 1 ? 'mensagem sua' : 'mensagens suas'}` : 'Suas mensagens e as públicas', Ico: IcoMensagens },
    { href: '#/biblia', titulo: 'Bíblia', texto: 'Leitura, busca e comentários por versículo', Ico: IcoBiblia },
    { href: '#/perfil', titulo: 'Perfil', texto: 'Seus dados, uso do assistente e conta', Ico: IcoPerfil },
    ...(perfil.papel === 'admin' ? [{ href: '#/admin', titulo: 'Administrador', texto: 'Doutrina, prompts, fontes, limites e usuários', Ico: IcoAdmin }] : []),
  ];
  return (
    <>
      <header className="bg-leather px-5 pb-8 text-white" style={{ paddingTop: 'max(28px, env(safe-area-inset-top))' }}>
        <div className="mx-auto max-w-3xl">
          <p className="m-0 text-[32px] font-semibold leading-none" style={{ fontFamily: 'var(--font-titulo)' }}>Púl<span className="text-gold">pito</span></p>
          <h1 className="mt-5 text-[26px] text-white">{saudacao(agora.getHours())}{primeiro ? `, ${primeiro}` : ''}.</h1>
          <p className="m-0 mt-1 text-[#e7cfd5] first-letter:uppercase">{data}</p>
        </div>
      </header>
      <main className="mx-auto -mt-4 grid max-w-3xl gap-3 px-4 sm:grid-cols-2">
        {atalhos.map(({ href, titulo, texto, Ico, destaque }) => (
          <a key={href} href={href} className={`cartao flex items-center gap-4 no-underline ${destaque ? 'sm:col-span-2 border-gold bg-goldsoft' : ''}`}>
            <span className={`grid h-12 w-12 flex-none place-items-center rounded-2xl ${destaque ? 'bg-leather text-white' : 'bg-soft text-wine'}`}><Ico className="h-6 w-6" /></span>
            <span><b className="block text-[19px]" style={{ fontFamily: 'var(--font-titulo)' }}>{titulo}</b><span className="text-[14.5px] text-mute">{texto}</span></span>
          </a>
        ))}
        {fila ? <p className="aviso m-0 sm:col-span-2">{fila} {fila === 1 ? 'alteração aguardando' : 'alterações aguardando'} internet para sincronizar.</p> : null}
      </main>
    </>
  );
}
