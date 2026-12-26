# Painel da equipe

Site separado do app com a análise geral, as vistorias da coleta e a edição do checklist. Usa o mesmo Firebase, com uma conta de administração.

## Testar no computador

1. `npm run emuladores`
2. Em outro terminal, `npm run painel:semear` (dados e contas fictícios, em `semear.mjs`)
3. `npm run painel:dev` e abrir http://127.0.0.1:5195

## Colocar no ar (uma vez)

1. **Regras:** `npm run regras:publicar`. Sem isso, o painel lê a coleta, mas não exclui nem edita o checklist.
2. **Login:** no console do Firebase, em Authentication → Método de login, ativar **E-mail/senha**.
3. **Conta:** em Authentication → Usuários, adicionar o e-mail do projeto com uma senha forte e copiar o **UID**.
4. **Acesso:** no Firestore, criar a coleção `equipe` com um documento cujo ID é esse UID (sem campos). É isso que libera a leitura.
5. **Cloudflare Pages:** criar outro projeto com o mesmo repositório, comando `npm run painel:build` e pasta de saída `dist-painel`.
6. **Domínio:** em Authentication → Configurações → Domínios autorizados, incluir o endereço do painel.

## Editar o checklist

1. Em **Checklist**, abra uma seção e toque na pergunta. Tudo fica em um rascunho, salvo sozinho.
2. Se a pergunta passou a perguntar **outra coisa**, use **Criar pergunta nova**. Se só ficou mais clara, basta editar.
3. Em **O que mudou**, veja como era cada item e desfaça o que quiser. Em **Revisar e publicar**, ajuste o aviso, que aparece no app.
4. Publicou errado? Em **Versões**, use "Voltar a esta" na versão boa.

Vistorias já criadas não mudam. Antes da primeira publicação, todos precisam estar com o app 1.0.0 ou mais novo.

O uso do dia a dia está em [`docs/manual-do-painel.md`](../docs/manual-do-painel.md). Quando alguém sair da equipe, troque a senha.
