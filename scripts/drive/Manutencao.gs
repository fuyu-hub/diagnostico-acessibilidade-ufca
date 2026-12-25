// Manutenção semanal: cópia de segurança no Drive e limpeza de grupos parados.
// Usa as funções de Codigo.gs. O arquivo é lido por scripts/restaurar-backup.mjs.

const PASTA_BACKUP = 'Backups';
const BACKUPS_GUARDADOS = 8; // semanas; é também o tempo até um dado excluído sumir das cópias
const DIAS_GRUPO_PARADO = 180;

/** As duas tarefas são independentes: a falha de uma não impede a outra. */
function manutencaoSemanal() {
  const falhas = [];
  [fazerBackup, limparGruposParados].forEach(tarefa => {
    try {
      tarefa();
    } catch (erro) {
      falhas.push(`${tarefa.name}: ${erro.message}`);
    }
  });
  if (falhas.length) throw new Error(falhas.join('; '));
}

/** Todos os documentos de uma coleção, no formato original do Firestore. */
function listarDocumentos(caminho, porPagina) {
  const lista = [];
  let pagina = '';
  do {
    const r = pedir(`${DOCUMENTOS}/${caminho}?pageSize=${porPagina}${pagina && `&pageToken=${encodeURIComponent(pagina)}`}`, {}) || {};
    lista.push(...(r.documents || []));
    pagina = r.nextPageToken || '';
  } while (pagina);
  return lista;
}

/**
 * Guarda a coleta e o checklist em um arquivo. Grupos ficam de fora: são temporários, têm nomes,
 * e cada aparelho já guarda a vistoria inteira.
 */
function fazerBackup() {
  const documentos = {};
  [['coleta', 300], ['checklist_versoes', 20], ['checklist_publicado', 20], ['checklist_rascunho', 20], ['checklist_imagens', 20]]
    .forEach(([colecao, porPagina]) => listarDocumentos(colecao, porPagina).forEach(d => {
      documentos[`${colecao}/${d.name.split('/').pop()}`] = d.fields || {};
    }));

  const criadoEm = new Date().toISOString();
  const raiz = DriveApp.getFolderById(PASTA_ID);
  const achadas = raiz.getFoldersByName(PASTA_BACKUP);
  const pasta = achadas.hasNext() ? achadas.next() : raiz.createFolder(PASTA_BACKUP);
  pasta.createFile(`backup-${criadoEm.slice(0, 10)}.json`,
    JSON.stringify({ formato: 'backup-caminho-acessivel', versao: 1, criadoEm, documentos }), 'application/json');

  // O novo já está gravado: os que passam da conta vão para a lixeira
  const arquivos = [];
  const todos = pasta.getFiles();
  while (todos.hasNext()) arquivos.push(todos.next());
  arquivos.filter(a => /^backup-\d{4}-\d{2}-\d{2}\.json$/.test(a.getName()))
    .sort((a, b) => b.getDateCreated() - a.getDateCreated())
    .slice(BACKUPS_GUARDADOS)
    .forEach(a => a.setTrashed(true));

  // O painel mostra esta data e alerta se ela ficar velha
  const vistorias = Object.keys(documentos).filter(c => c.startsWith('coleta/')).length;
  pedir(`${DOCUMENTOS}/sistema/backup`, {
    method: 'patch', contentType: 'application/json',
    payload: JSON.stringify({ fields: { feitoEm: { timestampValue: criadoEm }, vistorias: { integerValue: String(vistorias) } } }),
  });
  console.log(`Backup feito: ${Object.keys(documentos).length} documento(s), ${vistorias} vistoria(s).`);
}

/** Apaga do servidor os grupos sem ninguém sincronizar há muito tempo. As vistorias seguem nos aparelhos. */
function limparGruposParados() {
  const limite = Date.now() - DIAS_GRUPO_PARADO * 24 * 60 * 60 * 1000;
  let apagados = 0;
  listarDocumentos('grupos', 300).forEach(d => {
    const codigo = d.name.split('/').pop();
    const participantes = listarDocumentos(`grupos/${codigo}/participantes`, 300);
    const datas = [d.updateTime, ...participantes.map(p => p.updateTime)].map(t => Date.parse(t));
    // Data ilegível conta como recente: na dúvida, não apaga
    if (datas.some(t => !(t < limite))) return;
    [...participantes, d].forEach(x => pedir(`https://firestore.googleapis.com/v1/${x.name}`, { method: 'delete' }));
    apagados += 1;
  });
  console.log(`${apagados} grupo(s) parado(s) apagado(s).`);
}
