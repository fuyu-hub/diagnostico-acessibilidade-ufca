// Copia as vistorias da coleta (Firestore) para uma pasta do Google Drive, em JSON e PDF.
// Roda no Google Apps Script, na conta de quem o instala: não usa chave nem senha.
// Instalação em LEIAME.md. Função a executar uma vez: instalar.

const PROJETO = 'percurso-acessivel';
const PASTA_ID = '1xPMVYD3jiPAR4jEhGU4Pe_i3v6cJHBzX';
const POR_VEZ = 20;
const ROTULO = { conforme: 'Sim', nao_conforme: 'Não', nao_aplica: 'N/A' };

/** Autoriza, agenda as tarefas e já faz a primeira cópia e o primeiro backup. Pode ser executada de novo. */
function instalar() {
  ScriptApp.getProjectTriggers()
    .filter(t => ['copiarParaDrive', 'manutencaoSemanal'].includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('copiarParaDrive').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('manutencaoSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
  console.log('Pronto: vistorias novas a cada 15 minutos; backup e limpeza aos domingos.');
  fazerBackup();
  copiarParaDrive();
}

/**
 * Copia o que chegou depois da última cópia. Vistoria editada substitui os arquivos anteriores.
 * Uma vistoria com problema não segura as outras: fica anotada e é tentada de novo a cada vez,
 * até dar certo ou ser excluída da coleta. No fim, a falha é informada (o Google avisa por e-mail).
 */
function copiarParaDrive() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(1000)) return;
  try {
    const memoria = PropertiesService.getScriptProperties();
    const pasta = DriveApp.getFolderById(PASTA_ID);
    const novos = buscarColeta(memoria.getProperty('ultimoEnvio'));
    const antigos = JSON.parse(memoria.getProperty('comProblema') || '[]')
      .filter(id => !novos.some(r => r.id === id))
      .map(id => lerDocumento(`coleta/${id}`))
      .filter(Boolean);

    const falhas = [];
    let copiadas = 0;
    antigos.concat(novos).forEach(registro => {
      try {
        copiarVistoria(registro, pasta, memoria);
        copiadas += 1;
      } catch (erro) {
        falhas.push({ id: registro.id, motivo: erro.message });
      }
    });

    memoria.setProperty('comProblema', JSON.stringify(falhas.map(f => f.id).slice(0, 200)));
    if (novos.length) memoria.setProperty('ultimoEnvio', novos[novos.length - 1].enviadaEm);
    console.log(`${copiadas} vistoria(s) copiada(s).`);
    if (falhas.length) {
      throw new Error(`${falhas.length} vistoria(s) não copiada(s): ${falhas.slice(0, 5).map(f => `${f.id} (${f.motivo})`).join('; ')}`);
    }
  } finally {
    trava.releaseLock();
  }
}

function copiarVistoria(registro, pasta, memoria) {
  const checklist = checklistDaVersao(registro.versaoChecklist || '1.0');
  const nome = nomeDoArquivo(registro);
  // Monta tudo antes de gravar: uma falha aqui não deixa arquivo pela metade
  const conteudo = JSON.stringify({ ...registro, itens: itensComTexto(registro, checklist) }, null, 2);
  const paginas = Utilities.newBlob(montarHtml(registro, checklist), 'text/html', 'vistoria.html')
    .getAs('application/pdf').setName(`${nome}.pdf`);
  const json = pasta.createFile(`${nome}.json`, conteudo, 'application/json');
  const pdf = pasta.createFile(paginas);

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
}

// ---------- Checklist da versão em que a vistoria foi feita ----------

const checklists = {}; // versões já lidas nesta execução

/** Seções e perguntas da versão, no formato de Checklist.gs. A 1.0 vem de lá; as outras, do Firebase. */
function checklistDaVersao(versao) {
  if (versao === '1.0') return CHECKLIST;
  if (!Object.prototype.hasOwnProperty.call(checklists, versao)) {
    const doc = /^\d+\.\d+$/.test(versao) ? lerDocumento(`checklist_versoes/${versao}`) : null;
    if (!doc) throw new Error(`checklist versão ${String(versao).slice(0, 20)} não encontrado`);
    const { secoes, itens } = JSON.parse(doc.conteudo);
    checklists[versao] = secoes.map(s => ({
      nome: s.nome,
      itens: itens.filter(i => i.secaoId === s.id && i.tipo === 'tecnico').map(i => [i.id, i.pergunta]),
    }));
  }
  return checklists[versao];
}

/** Cada pergunta com a resposta dada, para o JSON se explicar sozinho. */
function itensComTexto(registro, checklist) {
  const respostas = registro.respostas || {};
  let numero = 0;
  return checklist.flatMap(secao => secao.itens.map(([id, pergunta]) => {
    numero += 1;
    return { numero, id, categoria: secao.nome, pergunta, resposta: ROTULO[respostas[id]] || 'Sem resposta' };
  }));
}

// ---------- Firestore ----------

const DOCUMENTOS = `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/(default)/documents`;

/** Faz o pedido e devolve a resposta, ou `null` se o documento não existe. */
function pedir(url, opcoes) {
  const resposta = UrlFetchApp.fetch(url, {
    ...opcoes,
    headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}`, 'X-Goog-User-Project': PROJETO },
    muteHttpExceptions: true,
  });
  const codigo = resposta.getResponseCode();
  if (codigo === 404) return null;
  if (codigo !== 200) throw new Error(`Firestore recusou a leitura (${codigo}): ${resposta.getContentText().slice(0, 500)}`);
  return JSON.parse(resposta.getContentText());
}

const comId = documento => ({ id: documento.name.split('/').pop(), ...lerCampos(documento.fields) });

function lerDocumento(caminho) {
  const documento = pedir(`${DOCUMENTOS}/${caminho.split('/').map(encodeURIComponent).join('/')}`, {});
  return documento && comId(documento);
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
  const linhas = pedir(`${DOCUMENTOS}:runQuery`, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ structuredQuery: consulta }),
  });
  if (!linhas) throw new Error('Firestore não encontrado: confira o nome do projeto.');
  return linhas.filter(l => l.document).map(l => comId(l.document));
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

function montarHtml(r, checklist) {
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

  const secoes = checklist.map(secao => {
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
<p>Esta cópia não traz fotos, observações, nome da escola nem nomes de pessoas. Checklist versão ${esc(r.versaoChecklist || '1.0')}. Código: ${esc(r.id)}</p></body></html>`;
}
