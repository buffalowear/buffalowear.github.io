// Gera a mensagem completa (tópicos, resumida, completa e notas por fonte).
// O navegador envia só os dados do formulário; o prompt é montado aqui.
import { formatarRef, lerRef, textoLeitura } from '@/lib/biblia';
import { TIPOS_SERMAO, type PedidoMensagem } from '@/lib/tipos';
import { buscarTrechos } from '@/lib/servidor/acervo';
import { carregarBiblia } from '@/lib/servidor/bibliaServidor';
import { carregarConfig, carregarFontes } from '@/lib/servidor/config';
import { ErroHttp, lerJson, rota, texto } from '@/lib/servidor/erros';
import { respostaEmFluxo } from '@/lib/servidor/fluxo';
import { pedirIA } from '@/lib/servidor/ia';
import { pedidoMensagem, sistemaMensagem } from '@/lib/servidor/prompts';
import { lerOrientacoes } from '@/lib/servidor/orientacoes';
import { autenticar } from '@/lib/servidor/sessao';
import { cancelarUso, concluirUso, reservarUso } from '@/lib/servidor/uso';

export const maxDuration = 300;

export const POST = rota(async (req) => {
  const { perfil, banco } = await autenticar(req);
  const corpo = await lerJson(req);
  const passagemBruta = texto(corpo.passagem, 80);
  if (!passagemBruta) throw new ErroHttp(400, 'Informe a passagem bíblica.');
  const ref = lerRef(passagemBruta);
  if (!ref) throw new ErroHttp(400, 'Não reconheci essa passagem. Escreva assim: João 3:1-16.');
  const biblia = await carregarBiblia();
  const leitura = textoLeitura(biblia, ref, 40);
  if (!leitura) throw new ErroHttp(400, 'Essa passagem não existe na Bíblia do aplicativo. Confira capítulo e versículos.');

  const pedido: PedidoMensagem = {
    passagem: formatarRef(ref),
    incluirRelato: corpo.incluirRelato !== false,
    tipo: (TIPOS_SERMAO as readonly string[]).includes(corpo.tipo as string) ? (corpo.tipo as string) : 'Expositivo',
    serie: texto(corpo.serie, 120),
    orientacoes: lerOrientacoes(corpo.orientacoes),
  };

  const [cfg, fontes] = await Promise.all([carregarConfig(banco), carregarFontes(banco)]);
  const idUso = await reservarUso(banco, perfil, 'mensagem', cfg);
  const o = pedido.orientacoes;
  const trechos = await buscarTrechos(banco, {
    passagem: pedido.passagem,
    textoLivre: [o.contexto, o.descricao, o.linha, o.objetivos, o.aplicacoes].filter(Boolean).join(' '),
    max: 5, limiteLetras: 8000,
  });

  return respostaEmFluxo(async (enviar) => {
    // A leitura bíblica vem direto da Bíblia do app, não da IA.
    enviar(`@@PASSAGEM ${pedido.passagem}\n@@LEITURA\n${leitura}\n`);
    try {
      const r = await pedirIA({
        modelo: cfg.modelo_mensagem,
        sistema: sistemaMensagem(cfg, fontes),
        pedido: pedidoMensagem(pedido, fontes, leitura, trechos),
        maxTokens: 32000,
        esforco: 'medium',
        aoEscrever: enviar,
        sinal: req.signal,
      });
      await concluirUso(banco, idUso, r);
      if (r.cortado) enviar('\n@@AVISO A mensagem ficou longa e foi cortada no fim. Revise as últimas seções.\n');
    } catch (e) {
      await cancelarUso(banco, idUso);
      throw e;
    }
  });
});
