// Indexa as apostilas da ICM de uma pasta do computador (PDF, DOCX, TXT).
// Use este script para arquivos grandes ou muitos de uma vez.
//
// Uso:  npm run apostilas -- "C:\caminho\da\pasta"        (acrescenta ao acervo)
//       npm run apostilas -- "pasta" --substituir         (apaga antes as de mesmo nome)
//
// Precisa do arquivo .env.local com NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { extrairTexto, indexarApostila } from '../lib/servidor/acervo';
import { bancoServico } from '../lib/servidor/supabase';

async function carregarEnv() {
  for (const nome of ['.env.local', '.env']) {
    const texto = await readFile(nome, 'utf8').catch(() => '');
    for (const linha of texto.split('\n')) {
      const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

async function listar(pasta: string): Promise<string[]> {
  const out: string[] = [];
  for (const item of await readdir(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, item.name);
    if (item.isDirectory()) out.push(...(await listar(caminho)));
    else if (/\.(pdf|docx|txt)$/i.test(item.name)) out.push(caminho);
  }
  return out.sort();
}

async function main() {
  const pasta = process.argv[2];
  const substituir = process.argv.includes('--substituir');
  if (!pasta) { console.error('Informe a pasta das apostilas. Ex.: npm run apostilas -- "./apostilas"'); process.exit(1); }
  await carregarEnv();
  const banco = bancoServico();
  const arquivos = await listar(pasta);
  if (!arquivos.length) { console.error('Nenhum PDF, DOCX ou TXT encontrado em ' + pasta); process.exit(1); }
  console.log(`${arquivos.length} arquivo(s) encontrado(s).`);
  let total = 0, falhas = 0;
  for (const arquivo of arquivos) {
    const nome = path.basename(arquivo).replace(/\.[^.]+$/, '');
    try {
      const texto = await extrairTexto(arquivo, new Uint8Array(await readFile(arquivo)));
      if (substituir) await banco.from('apostilas').delete().eq('nome', nome);
      const r = await indexarApostila(banco, nome, texto);
      total += r.trechos;
      console.log(`  ok  ${nome} — ${r.trechos} trechos`);
    } catch (e) {
      falhas++;
      console.log(`  ERRO  ${nome} — ${(e as Error).message}`);
    }
  }
  console.log(`Pronto: ${total} trechos indexados${falhas ? `, ${falhas} arquivo(s) com erro` : ''}.`);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
