// Ligação com a IA (Claude, da Anthropic). Roda SOMENTE no servidor:
// a chave ANTHROPIC_API_KEY nunca vai para o navegador.
import Anthropic from '@anthropic-ai/sdk';
import { ErroHttp } from './erros';

export type PedidoIA = {
  modelo: string;
  sistema: string;       // regras fixas (ficam em cache na Anthropic para baratear)
  pedido: string;        // o pedido desta vez
  maxTokens: number;
  esforco: 'low' | 'medium' | 'high';
  aoEscrever?: (pedaco: string) => void;   // chamado a cada trecho escrito
  sinal?: AbortSignal;
};
export type RespostaIA = { texto: string; entrada: number; saida: number; modelo: string; cortado: boolean };

let cliente: Anthropic | null = null;

// Modelos que aceitam o "plano B" automático quando um pedido é recusado.
const COM_PLANO_B = /^claude-(opus-5|sonnet-5-5|fable-5)/;

export const iaSimulada = () => process.env.IA_SIMULADA === '1';

export async function pedirIA(p: PedidoIA): Promise<RespostaIA> {
  if (iaSimulada()) return simular(p);
  if (!process.env.ANTHROPIC_API_KEY)
    throw new ErroHttp(503, 'O assistente ainda não foi configurado (falta a chave da Anthropic no servidor).');
  cliente ??= new Anthropic();

  try {
    const stream = cliente.beta.messages.stream(
      {
        model: p.modelo,
        max_tokens: p.maxTokens,
        thinking: { type: 'adaptive' },
        output_config: { effort: p.esforco },
        system: [{ type: 'text', text: p.sistema, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: p.pedido }],
        ...(COM_PLANO_B.test(p.modelo)
          ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
          : {}),
      },
      { signal: p.sinal },
    );
    if (p.aoEscrever) {
      const avisar = p.aoEscrever;
      stream.on('text', (pedaco) => avisar(pedaco));
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal')
      throw new ErroHttp(422, 'O assistente não pôde atender a este pedido. Reescreva as orientações e tente de novo.');
    const texto = final.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    if (!texto.trim()) throw new ErroHttp(502, 'O assistente não devolveu texto. Tente de novo.');
    const u = final.usage;
    return {
      texto,
      entrada: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0),
      saida: u.output_tokens || 0,
      modelo: final.model || p.modelo,
      cortado: final.stop_reason === 'max_tokens',
    };
  } catch (e) {
    if (e instanceof ErroHttp) throw e;
    if (e instanceof Anthropic.RateLimitError) throw new ErroHttp(429, 'Muitos pedidos ao assistente agora. Aguarde um minuto e tente de novo.');
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
      throw new ErroHttp(503, 'A chave da Anthropic no servidor é inválida ou está sem permissão.');
    if (e instanceof Anthropic.BadRequestError) {
      console.error('[pulpito] pedido recusado pela Anthropic', e.message);
      throw new ErroHttp(502, 'O assistente recusou o pedido (configuração do modelo). Avise o administrador.');
    }
    if (e instanceof Anthropic.APIConnectionError) throw new ErroHttp(502, 'Sem conexão com o assistente. Tente de novo.');
    if (e instanceof Anthropic.APIError) {
      console.error('[pulpito] erro da Anthropic', e.status, e.message);
      throw new ErroHttp(502, 'O assistente está indisponível no momento. Tente de novo em instantes.');
    }
    throw e;
  }
}

/** Tira um objeto JSON da resposta, mesmo que venha com texto em volta. */
export function extrairJson<T>(texto: string): T | null {
  const ini = texto.indexOf('{');
  const fim = texto.lastIndexOf('}');
  if (ini < 0 || fim <= ini) return null;
  try {
    return JSON.parse(texto.slice(ini, fim + 1)) as T;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------
// Modo de teste (IA_SIMULADA=1): devolve textos de exemplo sem gastar nada.
// ---------------------------------------------------------------------
async function simular(p: PedidoIA): Promise<RespostaIA> {
  let texto: string;
  if (p.pedido.includes('@@TITULO')) {
    texto = `@@TITULO
Mensagem de exemplo (IA simulada)
@@RELATO
Este é um texto de exemplo, escrito sem consultar a IA, apenas para testar o aplicativo.

O relato verdadeiro aparecerá aqui quando a chave da Anthropic estiver configurada.
@@TEMA
O Senhor Jesus é o centro da mensagem.
@@INTRODUCAO
Introdução de exemplo, com uma citação: {{João 3:16}}.

Segundo parágrafo da introdução.
@@PONTO O primeiro ponto
Desenvolvimento do primeiro ponto, citando {{Salmos 23:1-2}}.
@@PONTO O segundo ponto
Desenvolvimento do segundo ponto.
@@APLICACAO
Aplicação prática de exemplo.
@@PROFETICA
Aplicação profética de exemplo: {{1 Tessalonicenses 4:16-17}}.
@@CONCLUSAO
Conclusão de exemplo, com apelo.
@@TOPICOS
- Primeiro tópico do púlpito
- Segundo tópico do púlpito
- Terceiro tópico do púlpito
@@RESUMIDA
Mensagem resumida de exemplo, curta e direta, para leitura antes de pregar.
@@NOTAS holman
- Nota de exemplo na linha Holman
- Segunda nota
@@NOTAS thompson
- Nota de exemplo na linha Thompson
`;
  } else if (p.pedido.includes('"passagens"')) {
    const refs = ['Salmos 23:1-6', 'João 10:1-16', 'Isaías 40:27-31', 'Mateus 11:25-30', 'Romanos 8:28-39', '1 Reis 19:1-18', 'Lucas 15:11-32', 'Êxodo 14:10-31', 'Filipenses 4:4-13', 'Apocalipse 3:7-13'];
    texto = JSON.stringify({ passagens: refs.map((ref, i) => ({ ref, titulo: `Sugestão ${i + 1}`, motivo: 'Passagem de exemplo (IA simulada).' })) });
  } else {
    texto = '[Holman] Comentário de exemplo, escrito sem consultar a IA. [Wiersbe] Aplicação prática de exemplo.';
  }
  if (p.aoEscrever) {
    for (let i = 0; i < texto.length; i += 60) {
      p.aoEscrever(texto.slice(i, i + 60));
      await new Promise((r) => setTimeout(r, 5));
    }
  }
  return { texto, entrada: Math.ceil((p.sistema.length + p.pedido.length) / 4), saida: Math.ceil(texto.length / 4), modelo: 'simulada', cortado: false };
}
