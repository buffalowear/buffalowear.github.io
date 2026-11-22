// Acervo de apostilas da ICM: enviar (PDF/DOCX/TXT), listar e apagar. Só administrador.
import { extrairTexto, indexarApostila } from '@/lib/servidor/acervo';
import { ErroHttp, rota } from '@/lib/servidor/erros';
import { autenticarAdmin } from '@/lib/servidor/sessao';

export const maxDuration = 120;

export const GET = rota(async (req) => {
  const { banco } = await autenticarAdmin(req);
  const { data } = await banco.from('apostilas').select('id, nome, trechos, criado_em').order('criado_em', { ascending: false });
  return Response.json({ apostilas: data || [] });
});

export const POST = rota(async (req) => {
  const { banco } = await autenticarAdmin(req);
  let form: FormData;
  try { form = await req.formData(); } catch { throw new ErroHttp(400, 'Envie o arquivo da apostila.'); }
  const arquivo = form.get('arquivo');
  if (!(arquivo instanceof File) || !arquivo.size) throw new ErroHttp(400, 'Envie o arquivo da apostila.');
  if (arquivo.size > 4 * 1024 * 1024)
    throw new ErroHttp(413, 'Arquivo acima de 4 MB. Para arquivos grandes, use o script "npm run apostilas" no computador (veja o README).');
  const texto = await extrairTexto(arquivo.name, new Uint8Array(await arquivo.arrayBuffer()));
  const r = await indexarApostila(banco, arquivo.name.replace(/\.[^.]+$/, ''), texto);
  return Response.json({ apostila: { id: r.id, nome: arquivo.name, trechos: r.trechos } });
});

export const DELETE = rota(async (req) => {
  const { banco } = await autenticarAdmin(req);
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!id) throw new ErroHttp(400, 'Informe a apostila.');
  await banco.from('apostilas').delete().eq('id', id);
  return Response.json({ ok: true });
});
