import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { BibliaDados } from '@/lib/biblia';

let cache: Promise<BibliaDados> | null = null;

/** Texto da Bíblia Livre lido do arquivo public/biblia.json (fica em memória). */
export function carregarBiblia(): Promise<BibliaDados> {
  if (!cache) {
    cache = readFile(path.join(process.cwd(), 'public', 'biblia.json'), 'utf8')
      .then((t) => JSON.parse(t).b as BibliaDados)
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
}
