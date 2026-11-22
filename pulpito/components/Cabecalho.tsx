'use client';
import { IcoVoltar } from './Icones';
import { ir } from './contexto';

/** Cabeçalho de cada módulo, com o botão de voltar. */
export function Cabecalho({ titulo, sub, voltar = '/', children }: { titulo: string; sub?: string; voltar?: string; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 bg-leather text-white" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2">
        <button type="button" onClick={() => ir(voltar)} aria-label={voltar === '/' ? 'Voltar ao início' : 'Voltar'}
          className="grid h-11 w-11 flex-none place-items-center rounded-xl hover:bg-white/10">
          <IcoVoltar className="h-6 w-6" />
        </button>
        <div className="flex-1">
          <h1 className="truncate text-[22px] text-white">{titulo}</h1>
          {sub ? <p className="m-0 truncate text-[13px] text-[#e7cfd5]">{sub}</p> : null}
        </div>
        {children}
      </div>
    </header>
  );
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return <p className="p-8 text-center text-mute" role="status">{texto}</p>;
}

/** Janela de confirmação simples. */
export function Confirmar({ titulo, texto, acao, perigo, onSim, onNao }: { titulo: string; texto: string; acao: string; perigo?: boolean; onSim: () => void; onNao: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="cartao w-full max-w-sm">
        <h2 className="text-xl">{titulo}</h2>
        <p className="my-3 text-[15px]">{texto}</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onNao}>Cancelar</button>
          <button type="button" className={`btn ${perigo ? 'btn-perigo' : 'btn-pri'}`} onClick={onSim}>{acao}</button>
        </div>
      </div>
    </div>
  );
}
