// Tipos e listas compartilhados entre navegador e servidor.

export const CARGOS = ['Pastor', 'Ungido', 'Diácono', 'Obreiro', 'Jovem', 'Senhora', 'Outros'] as const;
export const TIPOS_SERMAO = ['Expositivo', 'Temático', 'Textual', 'Biográfico', 'Evangelístico'] as const;
export const OCASIOES = ['Culto de domingo', 'Culto de oração', 'Santa ceia', 'Culto de jovens', 'Seminário', 'Vigília', 'Culto nos lares', 'Evangelismo', 'Outro'] as const;
export const SITUACOES = ['rascunho', 'pronta', 'pregada'] as const;
export const ROTULO_SITUACAO: Record<string, string> = { rascunho: 'Rascunho', pronta: 'Pronta', pregada: 'Pregada' };
export const MODOS_COMENTARIO = ['resumido', 'completo', 'aprofundar'] as const;
export type ModoComentario = (typeof MODOS_COMENTARIO)[number];

export type Perfil = {
  id: string;
  email: string | null;
  nome: string;
  cargo: string;
  igreja: string;
  cidade: string;
  versao: string;
  papel: 'admin' | 'usuario';
  bloqueado: boolean;
  aceite_privacidade: string | null;
};

export type Fonte = { chave: string; curto: string; nome: string; cor: string; linha: string; guia: string; ordem: number; ativa: boolean };

export type Ponto = { titulo: string; texto: string };

/** As três partes da mensagem + notas por fonte. */
export type Conteudo = {
  leitura: string;
  relato: string;
  incluirRelato: boolean;
  tema: string;
  intro: string;
  pontos: Ponto[];
  aplicacao: string;
  profetica: string;
  conclusao: string;
  topicos: string;   // um tópico por linha
  resumida: string;
  notas: Record<string, string>;
};

/** Orientações internas do autor (nunca aparecem em mensagens públicas). */
export type Orientacoes = {
  contexto?: string;
  escolha?: string;
  dons?: string;
  descricao?: string;
  comentarios?: string;
  linha?: string;
  objetivos?: string;
  aplicacoes?: string;
  publico?: string;
  ocasiao?: string;
};

export type Mensagem = {
  id: string;
  autor_id: string;
  autor_linha: string;
  titulo: string;
  passagem: string;
  serie: string;
  tipo: string;
  situacao: 'rascunho' | 'pronta' | 'pregada';
  visibilidade: 'privada' | 'publica';
  conteudo: Conteudo;
  criado_em: string;
  atualizado_em: string;
};

export type Pregacao = { id: string; mensagem_id: string; autor_id: string; data: string; igreja: string; ocasiao: string };

export type PedidoMensagem = {
  passagem: string;
  incluirRelato: boolean;
  tipo: string;
  serie?: string;
  orientacoes: Orientacoes;
};

export type Sugestao = { ref: string; titulo: string; motivo: string };

export const conteudoVazio = (): Conteudo => ({
  leitura: '', relato: '', incluirRelato: true, tema: '', intro: '', pontos: [], aplicacao: '',
  profetica: '', conclusao: '', topicos: '', resumida: '', notas: {},
});
