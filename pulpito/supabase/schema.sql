-- =====================================================================
-- Púlpito — esquema do banco (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor do Supabase (uma vez).
-- Pode ser rodado de novo sem perder dados: usa "if not exists" e
-- recria apenas funções, gatilhos e regras de acesso.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabelas
-- ---------------------------------------------------------------------

-- Perfil de cada usuário (1 linha por conta de login)
create table if not exists public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  nome text not null default '',
  cargo text not null default 'Outros'
    check (cargo in ('Pastor','Ungido','Diácono','Obreiro','Jovem','Senhora','Outros')),
  igreja text not null default '',
  cidade text not null default '',
  versao text not null default 'Bíblia Livre',
  papel text not null default 'usuario' check (papel in ('admin','usuario')),
  bloqueado boolean not null default false,
  aceite_privacidade timestamptz,
  criado_em timestamptz not null default now()
);

-- Configurações do administrador (linha doutrinária, prompts, limites)
create table if not exists public.config (
  chave text primary key,
  valor jsonb not null,
  atualizado_em timestamptz not null default now()
);

-- Fontes de estudo (as 18 obras)
create table if not exists public.fontes (
  chave text primary key,
  curto text not null,
  nome text not null,
  cor text not null default '#4a1626',
  linha text not null default '',
  guia text not null default '',
  ordem int not null default 0,
  ativa boolean not null default true
);

-- Mensagens
create table if not exists public.mensagens (
  id uuid primary key default gen_random_uuid(),
  autor_id uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  autor_linha text not null default '',
  titulo text not null default '',
  passagem text not null default '',
  serie text not null default '',
  tipo text not null default 'Expositivo',
  situacao text not null default 'rascunho' check (situacao in ('rascunho','pronta','pregada')),
  visibilidade text not null default 'privada' check (visibilidade in ('privada','publica')),
  conteudo jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists mensagens_autor_idx on public.mensagens (autor_id, atualizado_em desc);
create index if not exists mensagens_publicas_idx on public.mensagens (visibilidade) where visibilidade = 'publica';

-- Orientações internas do autor (ficam em tabela separada para nunca
-- aparecerem a quem lê uma mensagem pública)
create table if not exists public.mensagens_orientacoes (
  mensagem_id uuid primary key references public.mensagens (id) on delete cascade,
  autor_id uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  dados jsonb not null default '{}'::jsonb
);

-- Registro de pregações (várias por mensagem)
create table if not exists public.pregacoes (
  id uuid primary key default gen_random_uuid(),
  mensagem_id uuid not null references public.mensagens (id) on delete cascade,
  autor_id uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  data date not null,
  igreja text not null default '',
  ocasiao text not null default '',
  criado_em timestamptz not null default now()
);
create index if not exists pregacoes_mensagem_idx on public.pregacoes (mensagem_id, data desc);

-- Versículos destacados
create table if not exists public.destaques (
  usuario_id uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  ref text not null,           -- "livro.capitulo.versiculo" (índices da Bíblia do app)
  cor text not null,
  primary key (usuario_id, ref)
);

-- Comentários de versículo já gerados (compartilhados entre todos)
create table if not exists public.comentarios_cache (
  livro int not null,
  capitulo int not null,
  versiculo int not null,
  modo text not null check (modo in ('resumido','completo','aprofundar')),
  texto text not null,
  criado_em timestamptz not null default now(),
  primary key (livro, capitulo, versiculo, modo)
);

-- Registro de uso da IA
create table if not exists public.uso_ia (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  tipo text not null,          -- mensagem | sugestoes | comentario | encontrar
  modelo text not null default '',
  tokens_entrada int not null default 0,
  tokens_saida int not null default 0,
  criado_em timestamptz not null default now()
);
create index if not exists uso_ia_usuario_idx on public.uso_ia (usuario_id, criado_em desc);

-- Acervo de apostilas (só o servidor lê)
create table if not exists public.apostilas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  trechos int not null default 0,
  criado_em timestamptz not null default now()
);
create table if not exists public.apostila_trechos (
  id bigint generated always as identity primary key,
  apostila_id uuid not null references public.apostilas (id) on delete cascade,
  titulo text not null default '',
  texto text not null,
  refs text[] not null default '{}',   -- "livro:capitulo" citados no trecho
  busca tsvector generated always as (to_tsvector('portuguese', titulo || ' ' || texto)) stored
);
create index if not exists apostila_trechos_busca_idx on public.apostila_trechos using gin (busca);
create index if not exists apostila_trechos_refs_idx on public.apostila_trechos using gin (refs);

-- ---------------------------------------------------------------------
-- 2. Funções de apoio
-- ---------------------------------------------------------------------

-- O usuário atual é administrador?
create or replace function public.sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid() and papel = 'admin' and not bloqueado);
$$;

-- O usuário atual pode usar o app (existe e não está bloqueado)?
create or replace function public.posso_usar() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid() and not bloqueado);
$$;

-- Cria o perfil automaticamente quando alguém se cadastra
create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, email, nome)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'nome', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil();

-- Preenche a linha do autor e a data de atualização de cada mensagem
create or replace function public.preparar_mensagem() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.perfis;
begin
  select * into p from public.perfis where id = new.autor_id;
  new.autor_linha := concat_ws(' · ',
    nullif(case when p.cargo <> 'Outros' and p.nome <> '' then p.nome || ' (' || p.cargo || ')' else p.nome end, ''),
    nullif(p.igreja, ''));
  if tg_op = 'UPDATE' then
    new.autor_id := old.autor_id;
    new.criado_em := old.criado_em;
  end if;
  if new.atualizado_em is null then new.atualizado_em := now(); end if;
  return new;
end;
$$;
drop trigger if exists ao_gravar_mensagem on public.mensagens;
create trigger ao_gravar_mensagem before insert or update on public.mensagens
  for each row execute function public.preparar_mensagem();

-- Torna alguém administrador pelo e-mail.
-- Uso (no SQL Editor):  select public.tornar_admin('seu-email@exemplo.com');
create or replace function public.tornar_admin(email_alvo text) returns text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.perfis set papel = 'admin', bloqueado = false
   where lower(email) = lower(trim(email_alvo));
  get diagnostics n = row_count;
  if n = 0 then
    return 'Nenhum usuário com esse e-mail. Cadastre-se no app primeiro e rode de novo.';
  end if;
  return 'Pronto: ' || email_alvo || ' agora é administrador.';
end;
$$;

-- Busca de trechos das apostilas (palavras-chave + referências bíblicas)
create or replace function public.buscar_trechos(consulta text, refs_alvo text[], limite int default 5)
returns table (id bigint, apostila text, titulo text, texto text, pontos real)
language sql stable security definer set search_path = public as $$
  select t.id, a.nome, t.titulo, t.texto,
         (case when consulta <> '' then ts_rank(t.busca, to_tsquery('portuguese', consulta)) else 0 end
          + case when t.refs && refs_alvo then 1 else 0 end)::real as pontos
    from public.apostila_trechos t
    join public.apostilas a on a.id = t.apostila_id
   where (consulta <> '' and t.busca @@ to_tsquery('portuguese', consulta))
      or t.refs && refs_alvo
   order by pontos desc
   limit greatest(1, least(limite, 20));
$$;

-- Estas funções não podem ser chamadas pelos usuários do app
revoke all on function public.tornar_admin(text) from public, anon, authenticated;
revoke all on function public.buscar_trechos(text, text[], int) from public, anon, authenticated;
revoke all on function public.criar_perfil() from public, anon, authenticated;
revoke all on function public.preparar_mensagem() from public, anon, authenticated;
grant execute on function public.buscar_trechos(text, text[], int) to service_role;
grant execute on function public.tornar_admin(text) to service_role;

-- ---------------------------------------------------------------------
-- 3. Regras de acesso (Row Level Security)
-- ---------------------------------------------------------------------
alter table public.perfis enable row level security;
alter table public.config enable row level security;
alter table public.fontes enable row level security;
alter table public.mensagens enable row level security;
alter table public.mensagens_orientacoes enable row level security;
alter table public.pregacoes enable row level security;
alter table public.destaques enable row level security;
alter table public.comentarios_cache enable row level security;
alter table public.uso_ia enable row level security;
alter table public.apostilas enable row level security;
alter table public.apostila_trechos enable row level security;

-- Permissões básicas: quem não entrou (anon) não acessa nada.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.perfis, public.fontes, public.mensagens, public.mensagens_orientacoes,
  public.pregacoes, public.destaques, public.comentarios_cache, public.uso_ia to authenticated;
grant insert, update, delete on public.mensagens, public.mensagens_orientacoes,
  public.pregacoes, public.destaques to authenticated;
-- O usuário só altera estes campos do próprio perfil (nunca "papel" nem "bloqueado"):
grant update (nome, cargo, igreja, cidade, versao, aceite_privacidade) on public.perfis to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- perfis: cada um vê e edita o seu; admin vê todos
drop policy if exists perfis_ver on public.perfis;
create policy perfis_ver on public.perfis for select to authenticated
  using (id = auth.uid() or public.sou_admin());
drop policy if exists perfis_editar on public.perfis;
create policy perfis_editar on public.perfis for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- fontes: todos os usuários leem; só o servidor (admin) altera
drop policy if exists fontes_ver on public.fontes;
create policy fontes_ver on public.fontes for select to authenticated using (true);

-- mensagens: o autor faz tudo; as públicas são só para leitura dos demais
drop policy if exists mensagens_ver on public.mensagens;
create policy mensagens_ver on public.mensagens for select to authenticated
  using (autor_id = auth.uid() or (visibilidade = 'publica' and public.posso_usar()));
drop policy if exists mensagens_criar on public.mensagens;
create policy mensagens_criar on public.mensagens for insert to authenticated
  with check (autor_id = auth.uid() and public.posso_usar());
drop policy if exists mensagens_editar on public.mensagens;
create policy mensagens_editar on public.mensagens for update to authenticated
  using (autor_id = auth.uid() and public.posso_usar()) with check (autor_id = auth.uid());
drop policy if exists mensagens_apagar on public.mensagens;
create policy mensagens_apagar on public.mensagens for delete to authenticated
  using (autor_id = auth.uid());

-- orientações internas: só o autor
drop policy if exists orientacoes_dono on public.mensagens_orientacoes;
create policy orientacoes_dono on public.mensagens_orientacoes for all to authenticated
  using (autor_id = auth.uid())
  with check (autor_id = auth.uid()
    and exists (select 1 from public.mensagens m where m.id = mensagem_id and m.autor_id = auth.uid()));

-- pregações: só o autor
drop policy if exists pregacoes_dono on public.pregacoes;
create policy pregacoes_dono on public.pregacoes for all to authenticated
  using (autor_id = auth.uid())
  with check (autor_id = auth.uid()
    and exists (select 1 from public.mensagens m where m.id = mensagem_id and m.autor_id = auth.uid()));

-- destaques: cada um os seus
drop policy if exists destaques_dono on public.destaques;
create policy destaques_dono on public.destaques for all to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

-- comentários em cache: todos leem; só o servidor grava
drop policy if exists comentarios_ver on public.comentarios_cache;
create policy comentarios_ver on public.comentarios_cache for select to authenticated
  using (public.posso_usar());

-- uso da IA: cada um vê o seu; admin vê todos; só o servidor grava
drop policy if exists uso_ver on public.uso_ia;
create policy uso_ver on public.uso_ia for select to authenticated
  using (usuario_id = auth.uid() or public.sou_admin());

-- config, apostilas e apostila_trechos: sem nenhuma regra para usuários,
-- ou seja, só o servidor (chave de serviço) lê e grava.
