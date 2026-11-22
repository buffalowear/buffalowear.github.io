/* eslint-disable @typescript-eslint/no-explicit-any */
// Banco de mentira, em memória, que imita o pedaço do cliente do Supabase
// usado pelas rotas. Serve para testar as rotas sem internet e sem custo.
type Linha = Record<string, any>;
type Filtro = (l: Linha) => boolean;

export class BancoFalso {
  tabelas: Record<string, Linha[]> = { perfis: [], config: [], fontes: [], uso_ia: [], comentarios_cache: [], apostilas: [], apostila_trechos: [] };
  tokens: Record<string, string> = {};   // token → id do usuário
  rpcs: { nome: string; args: any }[] = [];
  private seq = 1;

  auth = {
    getUser: async (token: string) => (this.tokens[token] ? { data: { user: { id: this.tokens[token] } }, error: null } : { data: { user: null }, error: { message: 'inválido' } }),
  };

  usuario(id: string, parte: Linha = {}) {
    this.tokens['token-' + id] = id;
    this.tabelas.perfis.push({ id, email: id + '@teste.com', nome: id, cargo: 'Outros', igreja: '', cidade: '', versao: '', papel: 'usuario', bloqueado: false, aceite_privacidade: 'x', criado_em: new Date().toISOString(), ...parte });
  }

  rpc = async (nome: string, args: any) => { this.rpcs.push({ nome, args }); return { data: [], error: null }; };

  from(tabela: string) {
    const linhas = (this.tabelas[tabela] ??= []);
    const filtros: Filtro[] = [];
    let acao: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
    let carga: any = null, unico: 'single' | 'talvez' | null = null, contar = false, devolver = false;
    const chavePrimaria: Record<string, string[]> = { config: ['chave'], fontes: ['chave'], comentarios_cache: ['livro', 'capitulo', 'versiculo', 'modo'] };
    const executar = () => {
      const alvo = () => linhas.filter((l) => filtros.every((f) => f(l)));
      let data: any = null;
      if (acao === 'select') data = alvo();
      else if (acao === 'insert') {
        const novas = (Array.isArray(carga) ? carga : [carga]).map((c) => ({ id: this.seq++, criado_em: new Date().toISOString(), tokens_entrada: 0, tokens_saida: 0, ...c }));
        linhas.push(...novas); data = novas;
      } else if (acao === 'upsert') {
        const pk = chavePrimaria[tabela] || ['id'];
        for (const c of Array.isArray(carga) ? carga : [carga]) {
          const i = linhas.findIndex((l) => pk.every((k) => l[k] === c[k]));
          if (i >= 0) linhas[i] = { ...linhas[i], ...c }; else linhas.push({ ...c });
        }
        data = carga;
      } else if (acao === 'update') { const a = alvo(); a.forEach((l) => Object.assign(l, carga)); data = a; }
      else if (acao === 'delete') { const a = alvo(); this.tabelas[tabela] = linhas.filter((l) => !a.includes(l)); data = a; }
      if (contar) return { data: null, count: (data as Linha[]).length, error: null };
      if (unico) {
        const primeiro = Array.isArray(data) ? data[0] : data;
        if (!primeiro && unico === 'single') return { data: null, error: { message: 'nenhuma linha' } };
        return { data: primeiro ?? null, error: null };
      }
      return { data: acao === 'select' || devolver ? data : null, error: null };
    };
    const q: any = {
      select: (_c?: string, o?: { count?: string; head?: boolean }) => { if (acao !== 'select') devolver = true; if (o?.head) contar = true; return q; },
      insert: (c: any) => { acao = 'insert'; carga = c; return q; },
      upsert: (c: any) => { acao = 'upsert'; carga = c; return q; },
      update: (c: any) => { acao = 'update'; carga = c; return q; },
      delete: () => { acao = 'delete'; return q; },
      eq: (k: string, v: any) => { filtros.push((l) => l[k] === v); return q; },
      match: (o: Linha) => { filtros.push((l) => Object.entries(o).every(([k, v]) => l[k] === v)); return q; },
      gte: (k: string, v: any) => { filtros.push((l) => l[k] >= v); return q; },
      in: (k: string, vs: any[]) => { filtros.push((l) => vs.includes(l[k])); return q; },
      order: () => q,
      limit: () => q,
      single: () => { unico = 'single'; return Promise.resolve(executar()); },
      maybeSingle: () => { unico = 'talvez'; return Promise.resolve(executar()); },
      then: (ok: any, falha: any) => Promise.resolve(executar()).then(ok, falha),
    };
    return q;
  }
}
