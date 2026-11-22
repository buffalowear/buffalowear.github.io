# Púlpito

Aplicativo web (instalável no celular) para preparo e gestão de mensagens bíblicas de pregadores da Igreja Cristã Maranata.

- **Gerar mensagem** com o assistente de IA, a partir de uma passagem ou de um contexto (tópicos, mensagem resumida, mensagem completa e notas por fonte de estudo).
- **Bíblia** (Bíblia Livre) com busca, destaques e comentário por versículo.
- **Mensagens**: lista, leitura, edição, registro de pregações, privada/pública, PDF.
- **Área do administrador**: linha doutrinária, textos dos comandos da IA, fontes, limites de uso, usuários e apostilas.
- Funciona **sem internet** para ler a Bíblia e ler/editar mensagens.

> Esta pasta (`pulpito/`) é um projeto separado do site da loja que está na raiz do repositório. Ela **não deve ser juntada ao ramo principal** do site: a loja é publicada pelo GitHub Pages, que não roda este tipo de aplicativo. O ideal é mover esta pasta para um repositório próprio.

---

## 1. O que você precisa ter

| Serviço | Para quê | Custo |
|---|---|---|
| [Supabase](https://supabase.com) | Banco de dados e login | Plano gratuito serve para começar. Ele **pausa o projeto após cerca de uma semana sem uso** (reativa-se pelo painel). |
| [Anthropic](https://console.anthropic.com) | A IA que escreve | **Pago por uso**, separado de qualquer assinatura do Claude. Precisa de cartão e créditos. |
| [Vercel](https://vercel.com) | Colocar o app na internet | Plano gratuito (Hobby) é **só para uso não comercial**. |
| Node.js 20 ou mais novo | Rodar no seu computador | Gratuito |

---

## 2. Configurar o Supabase

1. Entre em supabase.com e crie um projeto (**New project**). Anote a senha do banco.
2. No menu, abra **SQL Editor** → **New query**.
3. Abra o arquivo `supabase/schema.sql` deste projeto, copie tudo, cole no editor e clique em **Run**. Isso cria as tabelas e as regras de acesso.
4. Faça o mesmo com `supabase/fontes.sql` (cadastra as 18 fontes de estudo).
5. Abra **Project Settings → API** e copie três valores:
   - **Project URL**
   - chave **anon / public**
   - chave **service_role** (secreta: dá acesso total ao banco; nunca coloque no navegador nem publique)
6. Abra **Authentication → URL Configuration**:
   - **Site URL**: o endereço do app (ex.: `https://pulpito.vercel.app`). Para testar no computador, `http://localhost:3000`.
   - **Redirect URLs**: adicione os dois endereços acima.

Por padrão o Supabase exige que o usuário **confirme o e-mail** ao criar a conta. O envio de e-mails do plano gratuito é limitado a poucas mensagens por hora; para muitos cadastros, configure um serviço de e-mail próprio em **Authentication → Emails → SMTP Settings**.

### Login com Google

1. No [Google Cloud Console](https://console.cloud.google.com), crie um projeto → **APIs e serviços → Tela de consentimento OAuth** (tipo Externo; preencha nome do app e e-mail).
2. **Credenciais → Criar credenciais → ID do cliente OAuth** → tipo **Aplicativo da Web**.
3. Em **URIs de redirecionamento autorizados**, cole o endereço que o Supabase mostra em **Authentication → Sign In / Providers → Google** (termina em `/auth/v1/callback`).
4. Copie o **Client ID** e o **Client Secret** do Google para essa mesma tela do Supabase, ative o provedor e salve.

Se não quiser o login com Google agora, pule esta parte: o botão aparece, mas só funciona depois de configurado.

---

## 3. Variáveis de ambiente

São as "senhas" que o app usa para falar com os serviços. Copie `.env.example` para `.env.local` e preencha:

| Variável | Onde pegar | Vai para o navegador? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | Sim (é pública) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → chave anon/public | Sim (é pública) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → chave service_role | **Não. Só no servidor.** |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys | **Não. Só no servidor.** |
| `IA_SIMULADA` | Coloque `1` para testar sem gastar (textos de exemplo). Deixe vazio no site publicado. | Não |

O arquivo `.env.local` nunca vai para o GitHub (está no `.gitignore`).

---

## 4. Rodar no computador

```bash
cd pulpito
npm install
npm run dev
```

Abra http://localhost:3000. O uso sem internet (service worker) só liga na versão publicada ou com `npm run build && npm run start`.

---

## 5. Tornar-se administrador

1. Crie a sua conta pelo próprio app (e confirme o e-mail).
2. No Supabase, **SQL Editor**, rode (com o seu e-mail):

```sql
select public.tornar_admin('seu-email@exemplo.com');
```

3. Saia e entre de novo no app. Aparece o atalho **Administrador** no início e no Perfil.

Essa função só roda pelo painel do Supabase; nenhum usuário consegue chamá-la pelo app.

---

## 6. Publicar na Vercel

1. Entre em vercel.com com a sua conta do GitHub → **Add New → Project** → escolha o repositório.
2. Em **Root Directory**, clique em **Edit** e selecione a pasta **`pulpito`**. (Sem isso a Vercel tenta publicar o site da loja.)
3. Se o código ainda estiver num ramo que não é o principal, indique esse ramo como o de produção nas configurações do projeto na Vercel (opção de ramo de produção, em inglês *Production Branch*).
4. Em **Environment Variables**, cadastre as quatro variáveis da seção 3 (sem `IA_SIMULADA`).
5. Clique em **Deploy**. Ao terminar, a Vercel mostra o endereço do app.
6. Volte ao Supabase (**Authentication → URL Configuration**) e coloque esse endereço em **Site URL** e em **Redirect URLs**.

**Tempo de geração:** uma mensagem completa leva de 1 a 3 minutos. As rotas já pedem o tempo máximo (300 segundos). Se a Vercel cortar antes disso no seu plano, procure nas configurações do projeto a opção **Fluid Compute** (que aumenta o tempo permitido) e ative-a.

---

## 7. Apostilas da ICM

As apostilas servem só de referência de estilo e conteúdo para a geração de mensagens. Os usuários não as veem, e os comentários da Bíblia nunca as usam.

- **Pelo app:** Administrador → Apostilas → Enviar (PDF, DOCX ou TXT, até 4 MB cada).
- **Pelo computador** (arquivos grandes ou muitos de uma vez):

```bash
npm run apostilas -- "C:\caminho\da\pasta"
npm run apostilas -- "C:\caminho\da\pasta" --substituir   # troca as que têm o mesmo nome
```

PDF escaneado (só imagem, sem texto selecionável) não pode ser lido. A busca usa palavras-chave e as referências bíblicas citadas em cada trecho.

---

## 8. Bíblia

O texto é a **Bíblia Livre** (Almeida 1819, revisão 2018), licença Creative Commons Atribuição 4.0, obtida do repositório `midvash/bible-data`. O crédito aparece no app. O arquivo já vem pronto em `public/biblia.json`; para baixar de novo:

```bash
npm run biblia
```

As citações das mensagens são sempre tiradas desse texto: a IA escreve só a referência, e o app coloca o versículo.

---

## 9. Instalar no celular

Abra o endereço do app no celular e entre na sua conta.

- **Android (Chrome):** toque nos três pontinhos ⋮ → **Adicionar à tela inicial** (ou **Instalar app**).
- **iPhone/iPad (Safari):** toque em **Compartilhar** → **Adicionar à Tela de Início**.

Depois de instalado e aberto uma vez com internet, a Bíblia e as suas mensagens ficam no aparelho. Sem conexão dá para ler a Bíblia e ler/editar mensagens; as alterações sincronizam quando a internet voltar. Gerar com o assistente sempre precisa de internet.

---

## 10. Custo e segurança — leia antes de convidar pessoas

- **Limite diário:** em Administrador → Limites, defina quantas mensagens e consultas cada usuário pode fazer por dia (padrão: 5 mensagens e 40 consultas). É isso que impede a conta da IA de disparar. O administrador não tem limite.
- **Modelo de IA:** o padrão é o Claude Opus 5.5 (melhor qualidade). Na mesma tela dá para trocar por um modelo mais barato, separadamente para mensagens e para consultas.
- **Teto de gastos:** defina também um limite mensal no painel da Anthropic (Settings → Limits). É a proteção final.
- **Chaves:** a chave da Anthropic e a `service_role` do Supabase ficam só no servidor. Se alguma vazar, gere outra no painel do serviço.
- **Comandos da IA (prompts):** ficam no servidor; o navegador envia só os campos do formulário.
- **Dados pessoais (LGPD):** cargo e igreja indicam a religião da pessoa, que a lei trata como dado sensível. O app pede o aceite no cadastro e tem uma página de privacidade (`components/Privacidade.tsx`) — **revise esse texto** e inclua um contato seu.
- **Direitos autorais:** as notas impressas das Bíblias de estudo não são transcritas; a IA escreve com palavras próprias na linha de cada obra. As apostilas são material da igreja: envie só o que você tem autorização para usar.
- **Revisão humana:** a IA pode errar fatos históricos e referências. Confira antes de pregar.

---

## 11. Testes

```bash
npm test        # 58 testes
npm run lint    # verificação do código
```

- `tests/rotas.test.ts` — rotas do servidor: geração, limite diário, cache de comentários, permissões de administrador.
- `tests/banco.test.ts` — regras de acesso do `schema.sql` num Postgres de verdade em memória: mensagem privada × pública, orientações internas que não vazam, usuário que não consegue virar admin.
- `tests/unidades.test.ts` — leitura de referências bíblicas, citações e formato da mensagem.

Os testes não usam internet nem gastam com a IA.

---

## 12. Estrutura

```
app/            página única do app, manifesto e rotas do servidor (app/api)
components/     telas: Início, Mensagens, Leitura, Editor, Gerar, Bíblia, Perfil, Admin
lib/            funções compartilhadas (Bíblia, formato da mensagem, tipos)
lib/cliente/    navegador: login, armazenamento offline, fila de sincronização, PDF
lib/servidor/   servidor: IA, prompts, limites de uso, apostilas
prompts/        textos padrão dos comandos da IA (doutrina, estilo, simbologia, fontes)
public/         Bíblia, ícones e service worker (uso offline)
scripts/        importar a Bíblia e indexar apostilas
supabase/       schema.sql (tabelas e regras) e fontes.sql (18 fontes)
tests/          testes
referencia/     pulpito.html, a versão anterior usada como base
```
