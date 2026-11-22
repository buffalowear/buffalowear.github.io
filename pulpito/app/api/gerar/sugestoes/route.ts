// Sugere passagens bíblicas a partir de um contexto descrito pelo usuário.
import { formatarRef, lerRef } from '@/lib/biblia';
import { TIPOS_SERMAO, type Sugestao } from '@/lib/tipos';
import { buscarTrechos } from '@/lib/servidor/acervo';
import { carregarConfig } from '@/lib/servidor/config';
import { ErroHttp, lerJson, rota, texto } from '@/lib/servidor/erros';
import { extrairJson, pedirIA } from '@/lib/servidor/ia';
import { lerOrientacoes } from '@/lib/servidor/orientacoes';
import { pedidoSugestoes, sistemaConsulta } from '@/lib/servidor/prompts';
import { autenticar } from '@/lib/servidor/sessao';
import { cancelarUso, concluirUso, reservarUso } from '@/lib/servidor/uso';

export const maxDuration = 120;

export const POST = rota(async (req) => {
  const { perfil, banco } = await autenticar(req);
  const corpo = await lerJson(req);
  const contexto = texto(corpo.contexto, 3000);
  if (contexto.length < 10) throw new ErroHttp(400, 'Descreva o contexto da mensagem com um pouco mais de detalhe.');
  const evitar = (Array.isArray(corpo.evitar) ? corpo.evitar : []).map((x) => texto(x, 60)).filter(Boolean).slice(0, 40);
  const orientacoes = lerOrientacoes(corpo.orientacoes);

  const cfg = await carregarConfig(banco);
  const idUso = await reservarUso(banco, perfil, 'sugestoes', cfg);
  try {
    const trechos = await buscarTrechos(banco, { textoLivre: contexto, max: 8, limiteLetras: 3500 });
    const r = await pedirIA({
      modelo: cfg.modelo_consulta,
      sistema: sistemaConsulta(cfg),
      pedido: pedidoSugestoes({
        contexto, orientacoes, evitar, qtd: 10,
        tipo: (TIPOS_SERMAO as readonly string[]).includes(corpo.tipo as string) ? (corpo.tipo as string) : 'Expositivo',
        incluirRelato: corpo.incluirRelato !== false,
      }, trechos),
      maxTokens: 6000,
      esforco: 'low',
      sinal: req.signal,
    });
    const bruto = extrairJson<{ passagens?: Partial<Sugestao>[] }>(r.texto);
    const vistos = new Set(evitar);
    const passagens: Sugestao[] = [];
    for (const p of bruto?.passagens || []) {
      const ref = p?.ref ? lerRef(String(p.ref)) : null;
      if (!ref) continue;
      const nome = formatarRef(ref);
      if (vistos.has(nome)) continue;
      vistos.add(nome);
      passagens.push({ ref: nome, titulo: texto(p.titulo, 120), motivo: texto(p.motivo, 400) });
    }
    if (!passagens.length) throw new ErroHttp(502, 'O assistente não conseguiu sugerir passagens. Tente descrever o contexto de outra forma.');
    await concluirUso(banco, idUso, r);
    return Response.json({ passagens });
  } catch (e) {
    await cancelarUso(banco, idUso);
    throw e;
  }
});
