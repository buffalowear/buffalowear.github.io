// Quanto o usuário já usou do assistente hoje e quais são os limites.
import { carregarConfig } from '@/lib/servidor/config';
import { rota } from '@/lib/servidor/erros';
import { iaSimulada } from '@/lib/servidor/ia';
import { autenticar } from '@/lib/servidor/sessao';
import { usoDeHoje } from '@/lib/servidor/uso';

export const GET = rota(async (req) => {
  const { perfil, banco } = await autenticar(req);
  const [cfg, uso] = await Promise.all([carregarConfig(banco), usoDeHoje(banco, perfil.id)]);
  return Response.json({
    mensagens: uso.mensagens, consultas: uso.consultas,
    limiteMensagens: cfg.limite_mensagens_dia, limiteConsultas: cfg.limite_consultas_dia,
    semLimite: perfil.papel === 'admin',
    iaPronta: iaSimulada() || !!process.env.ANTHROPIC_API_KEY,
  });
});
