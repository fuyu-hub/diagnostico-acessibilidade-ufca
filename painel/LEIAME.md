# Painel da equipe

Site separado do app com a análise geral e as vistorias da coleta, para ver, baixar e excluir. Usa o mesmo Firebase, com uma conta de administração.

## Testar no computador

1. `npm run emuladores`
2. Em outro terminal, `npm run painel:semear` (dados e contas fictícios, em `semear.mjs`)
3. `npm run painel:dev` e abrir http://127.0.0.1:5195

## Colocar no ar (uma vez)

1. **Regras:** `npm run regras:publicar`. Sem isso, o painel lê, mas não exclui.
2. **Login:** no console do Firebase, em Authentication → Método de login, ativar **E-mail/senha**.
3. **Conta:** em Authentication → Usuários, adicionar o e-mail do projeto com uma senha forte e copiar o **UID**.
4. **Acesso:** no Firestore, criar a coleção `equipe` com um documento cujo ID é esse UID (sem campos). É isso que libera a leitura.
5. **Cloudflare Pages:** criar outro projeto com o mesmo repositório, comando `npm run painel:build` e pasta de saída `dist-painel`.
6. **Domínio:** em Authentication → Configurações → Domínios autorizados, incluir o endereço do painel.

Quando alguém sair da equipe, troque a senha.
