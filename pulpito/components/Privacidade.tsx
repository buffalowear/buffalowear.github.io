'use client';
import { Cabecalho } from './Cabecalho';

/** Política de privacidade (texto-base — o administrador deve revisar). */
export function Privacidade({ publico }: { publico?: boolean }) {
  return (
    <>
      {publico ? null : <Cabecalho titulo="Privacidade" voltar="/perfil" />}
      <main className="leitura mx-auto max-w-2xl p-5">
        {publico ? <p><a className="underline" href="#/">← Voltar</a></p> : null}
        <h2 className="mb-3 text-2xl text-wine">Política de privacidade do Púlpito</h2>
        <h3>Que dados guardamos</h3>
        <p>Seu e-mail (para o login), nome, cargo, igreja, cidade e versão bíblica preferida; as mensagens que você cria, as orientações que escreve para gerá-las, os registros de pregação, os versículos destacados e a contagem de uso do assistente.</p>
        <h3>Dados sensíveis</h3>
        <p>Cargo e igreja indicam a sua convicção religiosa, que a Lei Geral de Proteção de Dados (LGPD) trata como dado sensível. Eles são usados apenas para identificar a autoria das mensagens e só são guardados com o seu consentimento, dado no cadastro.</p>
        <h3>Quem vê o quê</h3>
        <p>Suas mensagens são privadas, a menos que você mesmo as marque como públicas. Numa mensagem pública, os demais usuários veem o texto e a sua linha de autoria (nome, cargo e igreja); nunca veem as orientações internas, os registros de pregação nem o seu e-mail. O administrador vê a lista de usuários (nome, e-mail, cargo, igreja, cidade) e o consumo do assistente.</p>
        <h3>Assistente de IA</h3>
        <p>Para gerar mensagens e comentários, o texto que você digita no formulário é enviado à Anthropic, empresa que fornece a inteligência artificial. Não escreva ali dados pessoais de terceiros (nomes de irmãos, doenças, situações familiares identificáveis).</p>
        <h3>Onde ficam os dados</h3>
        <p>No Supabase (banco de dados) e na Vercel (hospedagem), que podem manter servidores fora do Brasil. Uma cópia das suas mensagens e da Bíblia fica no seu aparelho, para uso sem internet.</p>
        <h3>Seus direitos</h3>
        <p>Você pode corrigir seus dados na tela de Perfil, apagar suas mensagens a qualquer momento e pedir ao administrador a exclusão completa da sua conta.</p>
        <h3>Texto bíblico</h3>
        <p>Bíblia Livre (BLIVRE), Copyright © 2018 Diego Santos, Mario Sérgio e Marco Teles. Licença Creative Commons Atribuição 4.0 Brasil. Dados obtidos do repositório midvash/bible-data.</p>
      </main>
    </>
  );
}
