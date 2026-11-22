// Testes das funções puras: referências bíblicas, citações e formato da mensagem.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatarRef, lerRef, refsCitadas, textoLeitura, transcreverCitacoes, type BibliaDados } from '@/lib/biblia';
import { lerMensagem } from '@/lib/formato';
import { termosDeBusca } from '@/lib/servidor/acervo';
import { inicioDoDia } from '@/lib/servidor/uso';

const biblia = JSON.parse(readFileSync('public/biblia.json', 'utf8')).b as BibliaDados;

describe('referências bíblicas', () => {
  it.each([
    ['João 3:16', 'João 3:16'], ['jo 3.16-18', 'João 3:16-18'], ['1 Reis 19:1-18', '1 Reis 19:1-18'], ['1Rs 19', '1 Reis 19'],
    ['Sl 23', 'Salmos 23'], ['I Coríntios 13:4', '1 Coríntios 13:4'], ['Cântico dos Cânticos 2:1', 'Cânticos 2:1'], ['Jó 1:21', 'Jó 1:21'],
    ['Apocalipse 3:7–13', 'Apocalipse 3:7-13'], ['2 Tessalonicenses 2:3', '2 Tessalonicenses 2:3'],
  ])('lê "%s"', (entrada, esperado) => {
    const r = lerRef(entrada);
    expect(r && formatarRef(r)).toBe(esperado);
  });
  it('recusa o que não é referência', () => {
    expect(lerRef('amor de Deus')).toBeNull();
    expect(lerRef('Hezequias 3:1')).toBeNull();
  });
  it('tem os 66 livros e 31.102 versículos', () => {
    expect(biblia).toHaveLength(66);
    expect(biblia.reduce((s, l) => s + l[2].reduce((a, c) => a + c.length, 0), 0)).toBe(31102);
  });
  it('monta a leitura e troca as citações pelo texto da Bíblia do app', () => {
    expect(textoLeitura(biblia, lerRef('Gênesis 1:1-2')!)).toMatch(/^1 No princípio criou Deus os céus e a terra\.\n2 /);
    const t = transcreverCitacoes('Está escrito: {{Gênesis 1:1}}. E também {{Hezequias 4:4}} e {{João 99:1}}.', biblia);
    expect(t).toBe('Está escrito: “No princípio criou Deus os céus e a terra.” (Gênesis 1:1). E também (Hezequias 4:4) e (João 99:1).');
  });
  it('acha as referências citadas num trecho de apostila', () => {
    expect(new Set(refsCitadas('Como lemos em Mateus 25:1-13 e em Êx 27.1, e também 1 Reis 19.'))).toEqual(new Set(['1:27', '10:19', '39:25']));
  });
});

describe('formato da mensagem gerada', () => {
  const bruto = `@@PASSAGEM João 3:16
@@LEITURA
16 Porque Deus amou
@@TITULO
O amor de Deus
@@RELATO
Era noite.

Nicodemos veio.
@@TEMA
Deus amou.
@@INTRODUCAO
Intro.
@@PONTO Deus amou
Texto um.
@@PONTO Deus deu
Texto dois.
@@APLICACAO
Aplicar.
@@PROFETICA
Maranata.
@@CONCLUSAO
Fim.
@@TOPICOS
- Primeiro
- Segundo
@@RESUMIDA
Resumo.
@@NOTAS holman
- nota a
- nota b
@@NOTAS thompson
- cadeia`;
  it('separa as três partes e as notas por fonte', () => {
    const { titulo, conteudo: c } = lerMensagem(bruto);
    expect(titulo).toBe('O amor de Deus');
    expect(c.leitura).toBe('16 Porque Deus amou');
    expect(c.relato).toBe('Era noite.\n\nNicodemos veio.');
    expect(c.pontos).toEqual([{ titulo: 'Deus amou', texto: 'Texto um.' }, { titulo: 'Deus deu', texto: 'Texto dois.' }]);
    expect(c.topicos).toBe('Primeiro\nSegundo');
    expect(c.resumida).toBe('Resumo.');
    expect(c.notas).toEqual({ holman: 'nota a\nnota b', thompson: 'cadeia' });
  });
  it('aceita texto parcial (durante a escrita ao vivo)', () => {
    const { titulo, conteudo } = lerMensagem(bruto.slice(0, bruto.indexOf('Texto um') + 4));
    expect(titulo).toBe('O amor de Deus');
    expect(conteudo.pontos).toHaveLength(1);
    expect(conteudo.resumida).toBe('');
  });
});

describe('apoio', () => {
  it('monta os termos de busca do acervo sem palavras vazias', () => {
    expect(termosDeBusca('Mensagem para o culto sobre a oração e a vigilância da Igreja')).toBe('oração | vigilância');
  });
  it('o dia do limite começa à meia-noite de Brasília', () => {
    expect(inicioDoDia(new Date('2026-11-22T02:00:00Z'))).toBe('2026-11-21T03:00:00.000Z');
    expect(inicioDoDia(new Date('2026-11-22T12:00:00Z'))).toBe('2026-11-22T03:00:00.000Z');
  });
});
