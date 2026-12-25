// Leitura de vistorias antigas em JSON para a coleta. Funções puras, testadas em src/testes/importacao.test.js.
// Daqui sai só a cópia reduzida: nome da escola, pessoas, fotos e observações ficam no computador de quem importa.
import { checklistDaVistoria, temChecklist } from '../src/dados/checklist.js';
import { montarCopiaPesquisa } from '../src/dados/coleta.js';
import { podeEnviarParaPesquisa } from '../src/dados/consentimento.js';
import { Vistoria } from '../src/dados/esquema.js';
import { converterLegadoParaCanonica, normalizarValorResposta } from '../src/dados/migracoes.js';
import { chaveLocal, diaDe } from './calculos.js';
import { texto } from './formato.js';

// Em 19/09/2026 as perguntas foram renumeradas. Trechos [código antigo, código atual, quantidade], conferidos
// pelo texto das perguntas. Ficam de fora as antigas triagens e a "segunda escada" (79 a 82), que não existe mais.
const TRECHOS = [
  [1, 1, 7], [9, 8, 4], [14, 12, 6], [21, 18, 5], [27, 23, 9], [37, 32, 1], [39, 33, 1], [41, 34, 20], [62, 54, 1],
  [64, 55, 8], [73, 63, 5], [84, 72, 7], [92, 79, 8], [101, 87, 3], [104, 184, 1], [105, 90, 13], [119, 103, 3],
  [123, 106, 11], [135, 117, 1], [137, 119, 10], [148, 129, 14], [163, 143, 1], [165, 144, 5], [171, 149, 19],
  [191, 168, 2], [194, 170, 3], [198, 173, 2], [201, 175, 8],
];
export const CODIGO_ATUAL = Object.fromEntries(
  TRECHOS.flatMap(([de, para, n]) => Array.from({ length: n }, (_, i) => [de + i, String(para + i)])),
);
const DIA_DA_TROCA = '2026-09-20';

/**
 * 'atual', 'antiga' ou 'incerta'. Todas dizem "checklist 1.0"; o que as separa são os códigos usados:
 * só a numeração antiga passa de 184, e só a atual tem triagens a partir de 1001.
 */
function numeracaoDe(bruta, canonica) {
  const codigos = Object.keys(bruta.respostas || bruta.dadosVistoria || {}).map(Number);
  const nova = codigos.some(c => c > 1000);
  const velha = codigos.some(c => c > 184 && c < 1000);
  if (nova && velha) return 'incerta';
  if (velha) return 'antiga';
  if (!canonica) return nova ? 'incerta' : 'antiga';
  // Convertida pelo app com a tabela antiga, que misturava perguntas
  if (nova && bruta.instituicao?.idLegado) return 'incerta';
  return nova || texto(bruta.dataCriacao) >= DIA_DA_TROCA ? 'atual' : 'incerta';
}

function comCodigosAtuais(bruta) {
  const dados = {};
  for (const [codigo, item] of Object.entries(bruta.respostas || bruta.dadosVistoria || {})) {
    const resposta = normalizarValorResposta(item?.resposta ?? item?.valor ?? item);
    if (CODIGO_ATUAL[codigo] && resposta) dados[CODIGO_ATUAL[codigo]] = { resposta };
  }
  return dados;
}

/** O mesmo arquivo gera sempre o mesmo código, para não entrar duas vezes. */
async function codigoFixo(bruta) {
  const base = JSON.stringify([bruta.id, bruta.criadaEm, bruta.nome, bruta.endereco, bruta.data]);
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(base)))]
    .map(b => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Data em AAAA-MM-DD. Sem a da ficha, vale o dia em que a vistoria foi criada, se estiver no arquivo. */
function dataDe(ficha, bruta) {
  const data = texto(ficha.data).trim();
  const br = data.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  if (/^\d{4}-\d{2}-\d{2}/.test(data)) return data.slice(0, 10);
  const criada = new Date(texto(bruta.dataCriacao || bruta.criadaEm));
  return Number.isNaN(criada.getTime()) ? '' : criada.toLocaleDateString('sv-SE');
}

/** Prepara uma vistoria. `impede`: por que não pode entrar. `avisos`: o que conferir antes. */
async function preparar(bruta) {
  if (!bruta || typeof bruta !== 'object' || Array.isArray(bruta)) throw new Error('não é uma vistoria');
  if (bruta.ficha) throw new Error('é uma cópia da coleta, não o arquivo exportado pelo app');

  const canonica = Vistoria.safeParse(bruta).success;
  const vistoria = converterLegadoParaCanonica(bruta);
  const id = canonica ? vistoria.vistoriaId : await codigoFixo(bruta);
  const numeracao = numeracaoDe(bruta, canonica);
  if (numeracao === 'antiga') vistoria.dadosVistoria = comCodigosAtuais(bruta);

  const checklist = checklistDaVistoria(vistoria);
  vistoria.dadosVistoria = Object.fromEntries(Object.entries(vistoria.dadosVistoria).filter(([c]) => checklist.ITENS_POR_ID[c]));

  const doApp = podeEnviarParaPesquisa(vistoria);
  const copia = montarCopiaPesquisa(vistoria, doApp ? undefined : { local: true, predio: true });
  // A versão do app que fez a vistoria não está no arquivo de cada uma: melhor sem do que com a do painel
  delete copia.versaoApp;
  if (numeracao === 'antiga') copia.triagem = {};
  if (!doApp) {
    copia.versaoTermo = 'nenhum';
    const data = dataDe(copia.ficha, bruta);
    if (data) copia.ficha.data = data;
    else delete copia.ficha.data;
  }

  const total = checklist.ITENS_TECNICOS.length;
  const respondidas = checklist.ITENS_TECNICOS.filter(i => copia.respostas[i.id]).length;
  const avisos = [];
  let impede = '';
  if (!temChecklist(vistoria)) impede = 'Usa uma versão do checklist que não existe no painel.';
  else if (numeracao === 'incerta') impede = 'Não dá para saber com certeza a que perguntas as respostas pertencem: as perguntas foram renumeradas em 19/09/2026.';
  else if (!respondidas) impede = 'Não tem nenhuma resposta.';
  if (numeracao === 'antiga') avisos.push('Anterior a 19/09/2026: respostas passadas para a numeração atual.');
  if (respondidas < total) avisos.push(`${total - respondidas} itens sem resposta.`);
  if (doApp) avisos.push('Feita já com o termo: depois de concluída, o app a envia sozinho.');
  if (!copia.ficha.data) avisos.push('Sem data: contará com o dia da importação.');
  if (!copia.ficha.endereco) avisos.push('Sem endereço: não será comparada com outras do mesmo local.');

  return {
    id, copia, respondidas, total, avisos, impede,
    nome: vistoria.blocoAvaliado, // só para reconhecer na tela; não faz parte da cópia
    editadaEm: vistoria.dataUltimaEdicao,
    escolhida: !impede && !doApp && (canonica && vistoria.status === 'concluida' || respondidas === total),
  };
}

/** Lê o texto de um arquivo. Uma vistoria com problema não impede as outras. */
export async function lerArquivo(nomeArquivo, conteudo) {
  let json;
  try {
    json = JSON.parse(conteudo);
  } catch {
    return { lidas: [], erros: [`${nomeArquivo}: não é um JSON válido.`] };
  }
  const brutas = Array.isArray(json) ? json : Array.isArray(json?.vistorias) ? json.vistorias : [json];
  const lidas = [];
  const erros = brutas.length ? [] : [`${nomeArquivo}: não tem vistorias.`];
  for (const [i, bruta] of brutas.entries()) {
    try {
      lidas.push(await preparar(bruta));
    } catch (e) {
      const motivo = e.name === 'ZodError' ? 'formato não reconhecido' : e.message.replace(/\.$/, '');
      erros.push(`${nomeArquivo}${brutas.length > 1 ? `, vistoria ${i + 1}` : ''}: ${motivo}.`);
    }
  }
  return { lidas, erros };
}

/** Junta o que foi lido, uma linha por vistoria (fica a mais nova), e compara com o que já está na coleta. */
export function conferir(lidas, registros) {
  const porId = new Map();
  lidas.forEach(l => {
    const outra = porId.get(l.id);
    if (!outra || l.editadaEm > outra.editadaEm) porId.set(l.id, l);
  });
  const jaTem = new Set(registros.map(r => r.id));
  const chave = r => (chaveLocal(r) ? `${chaveLocal(r)}|${diaDe(r)}` : null);
  const locais = new Set(registros.map(chave).filter(Boolean));
  const unicas = [...porId.values()];

  return unicas.map(l => {
    if (jaTem.has(l.id)) return { ...l, impede: 'Já está no painel.', escolhida: false };
    if (!l.impede && locais.has(chave(l.copia))) {
      return { ...l, escolhida: false, avisos: ['Já há no painel uma vistoria deste local, no mesmo dia. Confira se é a mesma.', ...l.avisos] };
    }
    if (!l.impede && chave(l.copia) && unicas.some(o => o !== l && !o.impede && chave(o.copia) === chave(l.copia))) {
      return { ...l, avisos: ['Há outra nestes arquivos do mesmo local, no mesmo dia. Confira se é a mesma.', ...l.avisos] };
    }
    return l;
  });
}
