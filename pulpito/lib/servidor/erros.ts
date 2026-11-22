// Erro com código HTTP e mensagem em português para mostrar ao usuário.
export class ErroHttp extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

type Manipulador<C> = (req: Request, ctx: C) => Promise<Response>;

/** Envolve uma rota: transforma ErroHttp em resposta JSON { erro }. */
export function rota<C = unknown>(fn: Manipulador<C>): Manipulador<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof ErroHttp) return Response.json({ erro: e.message }, { status: e.status });
      console.error('[pulpito] erro inesperado na rota', e);
      return Response.json({ erro: 'Erro inesperado no servidor. Tente de novo.' }, { status: 500 });
    }
  };
}

export async function lerJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const dados = await req.json();
    if (!dados || typeof dados !== 'object') throw new Error();
    return dados as T;
  } catch {
    throw new ErroHttp(400, 'Pedido inválido.');
  }
}

/** Texto limpo e com tamanho máximo (evita pedidos gigantes que custam caro). */
export function texto(valor: unknown, maximo = 4000): string {
  return typeof valor === 'string' ? valor.trim().slice(0, maximo) : '';
}
