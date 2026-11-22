import type { Orientacoes } from '@/lib/tipos';
import { texto } from './erros';

/** Lê e limita o tamanho das orientações enviadas pelo formulário. */
export function lerOrientacoes(bruto: unknown): Orientacoes {
  const o = (bruto && typeof bruto === 'object' ? bruto : {}) as Record<string, unknown>;
  return {
    contexto: texto(o.contexto, 3000), escolha: texto(o.escolha, 600), dons: texto(o.dons, 3000),
    descricao: texto(o.descricao, 3000), comentarios: texto(o.comentarios, 3000), linha: texto(o.linha, 3000),
    objetivos: texto(o.objetivos, 2000), aplicacoes: texto(o.aplicacoes, 2000),
    publico: texto(o.publico, 120), ocasiao: texto(o.ocasiao, 120),
  };
}
