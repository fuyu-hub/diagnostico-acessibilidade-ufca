# Cópia da coleta para o Google Drive

Copia cada vistoria recebida na coleção `coleta` para a pasta do projeto, em JSON e PDF, a cada 15 minutos.
Editar uma vistoria concluída substitui os dois arquivos; os antigos vão para a lixeira.

## Instalar (uma vez)

Use uma conta Google que tenha acesso ao projeto `percurso-acessivel` no Firebase **e** à pasta do Drive.

1. Em [script.google.com](https://script.google.com), crie um **Novo projeto**.
2. Em **Configurações do projeto**, marque **Mostrar o arquivo de manifesto "appsscript.json"**.
3. No **Editor**, substitua o conteúdo de `appsscript.json` e de `Código.gs` pelos arquivos desta pasta (`appsscript.json` e `Codigo.gs`).
4. Crie um arquivo de script chamado `Checklist` e cole `Checklist.gs`.
5. Escolha a função **instalar**, clique em **Executar** e autorize.

Se uma vistoria falhar, as outras seguem, o Google avisa por e-mail e o script tenta de novo a cada vez. Se ela for inválida, exclua-a da coleta pelo painel e o aviso para.

**Já tem o script instalado?** Substitua `Código.gs` e `Checklist.gs` pelos novos e salve. Não precisa executar `instalar` de novo.

## Manter

- Mudou o checklist pelo painel: nada a fazer. O script busca no Firebase as perguntas da versão de cada vistoria. `Checklist.gs` guarda só a versão 1.0, que vai dentro do app.
- Mudou a pasta: troque `PASTA_ID` em `Codigo.gs`.
- Pedido de exclusão: exclua a vistoria pelo painel **e** os dois arquivos no Drive (inclusive da lixeira). Apagar num lugar não apaga no outro. O código no fim do PDF é o id do documento.
- Copiar tudo de novo: em **Configurações do projeto → Propriedades do script**, apague `ultimoEnvio`.
