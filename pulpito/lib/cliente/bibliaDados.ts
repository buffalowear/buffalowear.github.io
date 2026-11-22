'use client';
import type { BibliaDados } from '@/lib/biblia';
import { gravar, ler } from './local';

let memoria: BibliaDados | null = null;
let carregando: Promise<BibliaDados> | null = null;

/** Carrega a Bíblia: primeiro do aparelho (offline), senão baixa e guarda. */
export function carregarBiblia(): Promise<BibliaDados> {
  if (memoria) return Promise.resolve(memoria);
  if (!carregando) {
    carregando = (async () => {
      let dados = await ler<BibliaDados | null>('biblia-v1', null);
      if (!dados) {
        const r = await fetch('/biblia.json');
        if (!r.ok) throw new Error('Falha ao baixar a Bíblia');
        dados = (await r.json()).b as BibliaDados;
        void gravar('biblia-v1', dados);
      }
      memoria = dados;
      return dados;
    })().catch((e) => { carregando = null; throw e; });
  }
  return carregando;
}

export const bibliaEmMemoria = () => memoria;
