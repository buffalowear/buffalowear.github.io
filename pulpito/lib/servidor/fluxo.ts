import { ErroHttp } from './erros';

/**
 * Resposta em fluxo (streaming): o texto vai para o navegador conforme é escrito.
 * Se algo falhar no meio, a última linha enviada é "@@ERRO mensagem".
 */
export function respostaEmFluxo(trabalho: (enviar: (pedaco: string) => void) => Promise<void>): Response {
  const cod = new TextEncoder();
  const corpo = new ReadableStream<Uint8Array>({
    async start(controle) {
      let aberto = true;
      const enviar = (pedaco: string) => {
        if (!aberto || !pedaco) return;
        try { controle.enqueue(cod.encode(pedaco)); } catch { aberto = false; }
      };
      try {
        await trabalho(enviar);
      } catch (e) {
        if (!(e instanceof ErroHttp)) console.error('[pulpito] erro durante a geração', e);
        enviar(`\n@@ERRO ${e instanceof ErroHttp ? e.message : 'A geração foi interrompida. Tente de novo.'}\n`);
      } finally {
        aberto = false;
        try { controle.close(); } catch { /* já fechado */ }
      }
    },
  });
  return new Response(corpo, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
  });
}
