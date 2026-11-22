// Configurações do administrador: linha doutrinária, textos dos prompts, limites e modelos.
import { carregarConfig, CONFIG_PADRAO, MODELOS, salvarConfig, validarConfig } from '@/lib/servidor/config';
import { ErroHttp, lerJson, rota } from '@/lib/servidor/erros';
import { autenticarAdmin } from '@/lib/servidor/sessao';

export const GET = rota(async (req) => {
  const { banco } = await autenticarAdmin(req);
  return Response.json({ config: await carregarConfig(banco), padrao: CONFIG_PADRAO, modelos: MODELOS });
});

export const PUT = rota(async (req) => {
  const { banco } = await autenticarAdmin(req);
  const mudancas = validarConfig(await lerJson(req));
  if (!Object.keys(mudancas).length) throw new ErroHttp(400, 'Nada para salvar.');
  await salvarConfig(banco, mudancas);
  return Response.json({ config: await carregarConfig(banco) });
});
