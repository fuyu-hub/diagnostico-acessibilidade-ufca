// Copia as vistorias da coleta (Firestore) para uma pasta do Google Drive, em JSON e PDF.
// Roda no Google Apps Script, na conta de quem o instala: não usa chave nem senha.
// Instalação em LEIAME.md. Função a executar uma vez: instalar.

const PROJETO = 'percurso-acessivel';
const PASTA_ID = '1xPMVYD3jiPAR4jEhGU4Pe_i3v6cJHBzX';
const POR_VEZ = 20;
const ROTULO = { conforme: 'Sim', nao_conforme: 'Não', nao_aplica: 'N/A' };

/** Autoriza, faz a primeira cópia e agenda as próximas a cada 15 minutos. */
function instalar() {
  copiarParaDrive();
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'copiarParaDrive')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('copiarParaDrive').timeBased().everyMinutes(15).create();
  console.log('Pronto: novas vistorias serão copiadas a cada 15 minutos.');
}

/** Copia o que chegou depois da última cópia. Vistoria editada substitui os arquivos anteriores. */
function copiarParaDrive() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(1000)) return;
  try {
    const memoria = PropertiesService.getScriptProperties();
    const pasta = DriveApp.getFolderById(PASTA_ID);
    const registros = buscarColeta(memoria.getProperty('ultimoEnvio'));

    registros.forEach(registro => {
      const nome = nomeDoArquivo(registro);
      const json = pasta.createFile(`${nome}.json`, JSON.stringify(registro, null, 2), 'application/json');
      const pdf = pasta.createFile(
        Utilities.newBlob(montarHtml(registro), 'text/html', 'vistoria.html').getAs('application/pdf').setName(`${nome}.pdf`));

      // Só depois de criar os novos, os da versão anterior vão para a lixeira
      const chave = `arquivos_${registro.id}`;
      JSON.parse(memoria.getProperty(chave) || '[]').forEach(id => {
        try {
          DriveApp.getFileById(id).setTrashed(true);
        } catch (erro) {
          console.warn(`Arquivo anterior não encontrado: ${id}`);
        }
      });
      memoria.setProperty(chave, JSON.stringify([json.getId(), pdf.getId()]));
      memoria.setProperty('ultimoEnvio', registro.enviadaEm);
    });
    console.log(`${registros.length} vistoria(s) copiada(s).`);
  } finally {
    trava.releaseLock();
  }
}

// ---------- Firestore ----------

function consultar(consulta) {
  const resposta = UrlFetchApp.fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/(default)/documents:runQuery`, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}`, 'X-Goog-User-Project': PROJETO },
      payload: JSON.stringify({ structuredQuery: consulta }),
      muteHttpExceptions: true,
    });
  if (resposta.getResponseCode() !== 200) {
    throw new Error(`Firestore recusou a leitura (${resposta.getResponseCode()}): ${resposta.getContentText().slice(0, 500)}`);
  }
  return JSON.parse(resposta.getContentText()).filter(r => r.document).map(r => r.document);
}

function buscarColeta(depoisDe) {
  const consulta = {
    from: [{ collectionId: 'coleta' }],
    orderBy: [{ field: { fieldPath: 'enviadaEm' }, direction: 'ASCENDING' }],
    limit: POR_VEZ,
  };
  if (depoisDe) {
    consulta.where = { fieldFilter: { field: { fieldPath: 'enviadaEm' }, op: 'GREATER_THAN', value: { timestampValue: depoisDe } } };
  }
  return consultar(consulta).map(d => ({ id: d.name.split('/').pop(), ...lerCampos(d.fields) }));
}

/** Converte o formato tipado do Firestore em valores comuns. */
function lerValor(v) {
  if ('mapValue' in v) return lerCampos(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(lerValor);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}

function lerCampos(campos) {
  return Object.fromEntries(Object.entries(campos || {}).map(([nome, v]) => [nome, lerValor(v)]));
}

// ---------- Arquivos ----------

function nomeDoArquivo(r) {
  const ficha = r.ficha || {};
  const data = String(ficha.data || r.enviadaEm).slice(0, 10);
  const local = [ficha.endereco || ficha.cidade || 'Local não informado', ficha.predio].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 80);
  return `${data} - ${local} - ${r.id.slice(0, 8)}`;
}

function esc(valor) {
  return String(valor === undefined || valor === null ? '' : valor)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Mesma conta do app: Sim / (Sim + Não) × 10; N/A fica fora. */
function notaDe(sim, nao) {
  return sim + nao ? (sim / (sim + nao) * 10).toFixed(1).replace('.', ',') : '–';
}

function montarHtml(r) {
  const f = r.ficha || {};
  const respostas = r.respostas || {};
  const resultado = r.resultado || {};
  const dataBr = d => String(d || '').slice(0, 10).split('-').reverse().join('/');

  const dados = [
    ['Endereço', f.endereco], ['Bloco ou prédio', f.predio], ['Bairro', f.bairro], ['Cidade', f.cidade],
    ['Rede', f.rede], ['Nível de ensino', [].concat(f.nivelEnsino || []).join(', ')],
    ['Alunos', f.numAlunos], ['Pavimentos', f.numPavimentos], ['Ano de construção', f.anoConstrucao],
    ['Data da vistoria', dataBr(f.data)], ['Horário', [f.horarioInicio, f.horarioTermino].filter(Boolean).join(' a ')],
  ].map(([rotulo, valor]) => `<tr><th>${rotulo}</th><td>${esc(valor) || 'Não informado'}</td></tr>`).join('');

  const secoes = CHECKLIST.map(secao => {
    const conta = valor => secao.itens.filter(([id]) => respostas[id] === valor).length;
    return { ...secao, sim: conta('conforme'), nao: conta('nao_conforme'), na: conta('nao_aplica') };
  });
  const resumo = secoes.map(s =>
    `<tr><td>${esc(s.nome)}</td><td>${s.sim}</td><td>${s.nao}</td><td>${s.na}</td><td>${notaDe(s.sim, s.nao)}</td></tr>`).join('');

  let numero = 0;
  const itens = secoes.map(s => `<h2>${esc(s.nome)}</h2><table><tr><th>N°</th><th>Item</th><th>Resposta</th></tr>${
    s.itens.map(([id, pergunta]) => {
      numero += 1;
      return `<tr><td>${numero}</td><td>${esc(pergunta)}</td><td>${ROTULO[respostas[id]] || 'Sem resposta'}</td></tr>`;
    }).join('')}</table>`).join('');

  const nota = typeof resultado.nota === 'number' ? resultado.nota.toFixed(1).replace('.', ',') : '–';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body{font-family:Arial,sans-serif;font-size:10pt;color:#111}
h1{font-size:17pt;margin:0 0 4pt}h2{font-size:12pt;margin:16pt 0 4pt}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:4pt;text-align:left;vertical-align:top}
th{background:#eee}tr{page-break-inside:avoid}
</style></head><body><h1>Vistoria de acessibilidade</h1>
<p><strong>IAA geral: ${nota}</strong> (${esc(resultado.faixa) || 'sem classificação'})</p>
<table>${dados}</table>
<h2>Resultado por categoria</h2>
<table><tr><th>Categoria</th><th>Sim</th><th>Não</th><th>N/A</th><th>IAA</th></tr>${resumo}</table>
${itens}
<p>Esta cópia não traz fotos, observações, nome da escola nem nomes de pessoas. Código: ${esc(r.id)}</p></body></html>`;
}
