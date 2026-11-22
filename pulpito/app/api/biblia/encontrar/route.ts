// Encontra uma passagem a partir da descrição da história ("onde está na Bíblia…").
import { formatarRef, lerRef } from '@/lib/biblia';
import type { Sugestao } from '@/lib/tipos';
import { carregarConfig } from '@/lib/servidor/config';
import { ErroHttp, lerJson, rota, texto } from '@/lib/servidor/erros';
import { extrairJson, pedirIA } from '@/lib/servidor/ia';
import { pedidoEncontrar, sistemaConsulta } from '@/lib/servidor/prompts';
import { autenticar } from '@/lib/servidor/sessao';
import { cancelarUso, concluirUso, reservarUso } from '@/lib/servidor/uso';

export const maxDuration = 60;

export const POST = rota(async (req) => {
  const { perfil, banco } = await autenticar(req);
  const corpo = await lerJson(req);
  const descricao = texto(corpo.descricao, 1000);
  if (descricao.length < 5) throw new ErroHttp(400, 'Descreva a história ou o versículo que você procura.');
  const cfg = await carregarConfig(banco);
  const idUso = await reservarUso(banco, perfil, 'encontrar', cfg);
  try {
    const r = await pedirIA({ modelo: cfg.modelo_consulta, sistema: sistemaConsulta(cfg), pedido: pedidoEncontrar(descricao), maxTokens: 2000, esforco: 'low', sinal: req.signal });
    const bruto = extrairJson<{ passagens?: Partial<Sugestao>[] }>(r.texto);
    const passagens: Sugestao[] = [];
    for (const p of bruto?.passagens || []) {
      const ref = p?.ref ? lerRef(String(p.ref)) : null;
      if (ref) passagens.push({ ref: formatarRef(ref), titulo: texto(p.titulo, 120), motivo: texto(p.motivo, 400) });
    }
    await concluirUso(banco, idUso, r);
    return Response.json({ passagens: passagens.slice(0, 3) });
  } catch (e) {
    await cancelarUso(banco, idUso);
    throw e;
  }
});
