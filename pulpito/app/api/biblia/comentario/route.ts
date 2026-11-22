// Comentário de um versículo (resumido, completo ou aprofundar).
// Usa só as fontes de estudo — nunca as apostilas. O resultado fica em cache
// compartilhado: o mesmo versículo/modo só é gerado (e pago) uma vez.
import { limparVerso, LIVROS } from '@/lib/biblia';
import { MODOS_COMENTARIO, type ModoComentario } from '@/lib/tipos';
import { carregarBiblia } from '@/lib/servidor/bibliaServidor';
import { carregarConfig, carregarFontes } from '@/lib/servidor/config';
import { ErroHttp, lerJson, rota } from '@/lib/servidor/erros';
import { respostaEmFluxo } from '@/lib/servidor/fluxo';
import { pedirIA } from '@/lib/servidor/ia';
import { pedidoComentario, sistemaConsulta } from '@/lib/servidor/prompts';
import { autenticar } from '@/lib/servidor/sessao';
import { cancelarUso, concluirUso, reservarUso } from '@/lib/servidor/uso';

export const maxDuration = 180;

export const POST = rota(async (req) => {
  const { perfil, banco } = await autenticar(req);
  const corpo = await lerJson(req);
  const livro = Number(corpo.livro), capitulo = Number(corpo.capitulo), versiculo = Number(corpo.versiculo);
  const modo = corpo.modo as ModoComentario;
  if (!MODOS_COMENTARIO.includes(modo)) throw new ErroHttp(400, 'Modo de comentário inválido.');
  const biblia = await carregarBiblia();
  const cap = biblia[livro]?.[2]?.[capitulo];
  if (!Number.isInteger(livro) || !Number.isInteger(capitulo) || !Number.isInteger(versiculo) || !cap || !cap[versiculo - 1])
    throw new ErroHttp(400, 'Versículo não encontrado.');

  const chave = { livro, capitulo, versiculo, modo };
  const { data: salvo } = await banco.from('comentarios_cache').select('texto').match(chave).maybeSingle();
  if (salvo?.texto) return new Response(salvo.texto, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Pulpito-Cache': '1' } });

  const [cfg, fontes] = await Promise.all([carregarConfig(banco), carregarFontes(banco)]);
  const idUso = await reservarUso(banco, perfil, 'comentario', cfg);
  const vizinhos = (de: number, ate: number) => {
    const out: string[] = [];
    for (let n = de; n <= ate; n++) if (n >= 1 && n <= cap.length && n !== versiculo) out.push(`${n} ${limparVerso(cap[n - 1])}`);
    return out.join(' ');
  };

  return respostaEmFluxo(async (enviar) => {
    try {
      const r = await pedirIA({
        modelo: cfg.modelo_consulta,
        sistema: sistemaConsulta(cfg),
        pedido: pedidoComentario({
          modo, livro: LIVROS[livro], cap: capitulo + 1, vers: versiculo, total: cap.length,
          texto: limparVerso(cap[versiculo - 1]), antes: vizinhos(versiculo - 2, versiculo - 1), depois: vizinhos(versiculo + 1, versiculo + 2),
        }, fontes, cfg),
        maxTokens: modo === 'aprofundar' ? 8000 : 3000,
        esforco: 'low',
        aoEscrever: enviar,
        sinal: req.signal,
      });
      await concluirUso(banco, idUso, r);
      if (!r.cortado) await banco.from('comentarios_cache').upsert({ ...chave, texto: r.texto.trim() });
    } catch (e) {
      await cancelarUso(banco, idUso);
      throw e;
    }
  });
});
