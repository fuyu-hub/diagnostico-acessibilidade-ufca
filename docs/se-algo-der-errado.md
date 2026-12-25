# Se algo der errado

## No app

| O que acontece | O que fazer |
|---|---|
| Uma vistoria sumiu | Veja se é o mesmo aparelho e navegador. Se houver backup, use **Ajustes → Restaurar Backup** |
| "Falta o checklist desta vistoria" | Conecte à internet e toque em **Tentar de novo**. As respostas estão guardadas |
| "Não foi possível sincronizar" no grupo | As respostas estão no aparelho. Confira a internet e toque para sincronizar |
| "Grupo encerrado" | Ficou meses parado e saiu do servidor. A vistoria continua no aparelho e gera relatórios |
| "O servidor não aceitou o envio" | O app tenta de novo sozinho. Se durar mais de um dia, avise a pessoa técnica |
| Pouco espaço no aparelho | Faça backup, confira o arquivo e só então exclua vistorias antigas |

## No painel

| O que acontece | O que fazer |
|---|---|
| "Esta conta não tem acesso ao painel" | O código da conta não está na coleção `equipe` do Firestore. Avise a pessoa técnica |
| O e-mail de senha nova não chega | Veja o spam. Quem é dono do projeto no Firebase também pode redefinir |
| "O rascunho foi alterado em outra aba" | Abra o rascunho mais recente e refaça só a última mudança |
| Versão publicada com erro | **Checklist → Versões → Voltar a esta**, na versão boa |
| "A última foi há X dias", no Backup | Em [script.google.com](https://script.google.com), abra o projeto e veja **Execuções**. Enquanto isso, use **Baixar tudo** |

## No Google Drive

| O que acontece | O que fazer |
|---|---|
| Vistorias não aparecem na pasta | Espere 15 minutos. Depois, veja **Execuções** no script |
| E-mail do Google dizendo que o script falhou | Abra **Execuções** e leia a mensagem. "Checklist versão X não encontrado" indica um envio inválido: exclua a vistoria pelo painel |
| Pedido de nova autorização | Abra o script e execute `instalar` de novo |

## Perda de dados no servidor (pessoa técnica)

1. Pare de publicar e de excluir.
2. Pegue o backup mais recente, da pasta "Backups" ou do "Baixar tudo".
3. Veja o que seria restaurado, sem gravar nada: `npm run backup:restaurar -- chave.json backup.json`
4. Se estiver certo, repita com `-- chave.json backup.json --gravar`. O que já existe no servidor é mantido.
5. Exclua de novo, pelo painel, as vistorias apagadas a pedido depois daquele backup.

A chave da conta de serviço é secreta: gere no Firebase, use e apague em seguida. Nunca a envie por mensagem nem a ponha no repositório.

## Quem chamar

Preencha e mantenha atualizado fora do repositório, que é público: coordenação, pessoa técnica e dono das contas.
