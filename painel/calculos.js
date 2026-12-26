// Cálculos da análise geral. Funções puras, testadas em src/testes/analise.test.js.
// A média do IAA é a média das notas das vistorias: cada vistoria pesa igual, tenha quantos itens tiver.
import { checklistDaVistoria } from '../src/dados/checklist.js';
import { classificarNota } from '../src/dados/classificacao.js';
import { celula } from '../src/dados/coletaCsv.js';
import { indiceDe, normalizar, texto } from './formato.js';

export const MINIMO_CONFIAVEL = 5;
export const DIMENSOES = { cidade: 'Cidade', rede: 'Rede', nivel: 'Nível de ensino' };

export const FAIXAS = [0, 4, 7, 9].map(minimo => classificarNota(minimo));

// ---------- Leitura de um registro ----------

/** "Crato, CE", "crato" e "Crato - CE" são a mesma cidade. */
const chaveCidade = r => normalizar(texto(r.ficha?.cidade)).replace(/[\s,/-]+ce$/, '').trim();

/** Data da vistoria (AAAA-MM-DD). As do termo 2.0 não a têm: vale o dia em que chegaram. */
export function diaDe(r) {
  const data = texto(r.ficha?.data);
  if (/^\d{4}-\d{2}-\d{2}$/.test(data)) return data;
  const envio = new Date(texto(r.enviadaEm));
  return Number.isNaN(envio.getTime()) ? '' : envio.toLocaleDateString('sv-SE');
}

function palavrasDoEndereco(r) {
  return normalizar(texto(r.ficha?.endereco))
    .replace(/n[º°o.]+\s*(?=\d)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim().split(' ').filter(Boolean)
    .map(p => ({ r: 'rua', av: 'avenida', numero: '', n: '' }[p] ?? p))
    .filter(Boolean);
}

/** "Bloco A", "bl. A" e "a" são o mesmo prédio. */
const chavePredio = r => normalizar(texto(r.ficha?.predio))
  .replace(/[^a-z0-9]+/g, ' ').replace(/\b(bloco|bl|predio)\b/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Identifica o local, ou `null` se não dá para afirmar que é o mesmo. Endereço sem número
 * ("Zona rural, s/n") não basta. Sem o bloco ou prédio informado, o ano de construção e os
 * pavimentos ajudam a separar prédios de um mesmo endereço.
 */
export function chaveLocal(r) {
  const palavras = palavrasDoEndereco(r);
  if (!palavras.some(p => /\d/.test(p))) return null;
  const predio = chavePredio(r);
  const qual = predio ? ['predio', predio] : [texto(r.ficha?.anoConstrucao), texto(r.ficha?.numPavimentos)];
  return [palavras.join(' '), chaveCidade(r), ...qual].join('|');
}

// Valores de um registro em cada dimensão, como { chave, rotulo }. Uma escola pode ter vários níveis.
const VALORES = {
  cidade: r => [{ chave: chaveCidade(r), rotulo: texto(r.ficha?.cidade).trim() }],
  rede: r => [{ chave: normalizar(texto(r.ficha?.rede)), rotulo: texto(r.ficha?.rede).trim() }],
  nivel: r => [].concat(r.ficha?.nivelEnsino ?? []).map(n => ({ chave: normalizar(texto(n)), rotulo: texto(n).trim() })),
};
const valoresDe = (r, dimensao) => {
  const valores = VALORES[dimensao](r).filter(v => v.chave);
  return valores.length ? valores : [{ chave: '', rotulo: 'Não informado' }];
};

// ---------- Recorte ----------

/** Opções de um filtro, em ordem alfabética. */
export function opcoesDe(registros, dimensao) {
  const opcoes = new Map();
  registros.forEach(r => valoresDe(r, dimensao).forEach(v => {
    if (!opcoes.has(v.chave)) opcoes.set(v.chave, v.rotulo);
  }));
  return [...opcoes].map(([chave, rotulo]) => ({ chave, rotulo })).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
}

export const importada = r => r.origem === 'importada';

/** `filtros`: { cidade, rede, nivel, de, ate, origem }; ausente ou `null` não filtra. */
export function recortar(registros, filtros = {}) {
  return registros.filter(r => Object.keys(DIMENSOES).every(
    d => filtros[d] == null || valoresDe(r, d).some(v => v.chave === filtros[d]),
  ) && (!filtros.origem || importada(r) === (filtros.origem === 'importada'))
    && (!filtros.de || diaDe(r) >= filtros.de) && (!filtros.ate || diaDe(r) <= filtros.ate));
}

/** Só a vistoria mais recente de cada local. */
export function maisRecentes(registros) {
  const momento = r => `${diaDe(r)} ${texto(r.ficha?.horarioInicio)} ${texto(r.enviadaEm)}`;
  const porLocal = new Map();
  registros.forEach(r => {
    const chave = chaveLocal(r) ?? `id:${r.id}`;
    const atual = porLocal.get(chave);
    if (!atual || momento(r) > momento(atual)) porLocal.set(chave, r);
  });
  return registros.filter(r => porLocal.get(chaveLocal(r) ?? `id:${r.id}`) === r);
}

/** Pares que talvez sejam o mesmo local, escrito de outro jeito. Para conferência humana. */
export function parecidos(registros) {
  const dados = registros.map(r => ({ r, cidade: chaveCidade(r), predio: chavePredio(r), palavras: new Set(palavrasDoEndereco(r)) }))
    .filter(d => d.palavras.size > 0);
  const pares = [];
  dados.forEach((a, i) => dados.slice(i + 1).forEach(b => {
    if (a.cidade !== b.cidade) return;
    // Blocos com nomes diferentes não são dúvida
    if (a.predio && b.predio && a.predio !== b.predio) return;
    const comuns = [...a.palavras].filter(p => b.palavras.has(p)).length;
    if (comuns / (a.palavras.size + b.palavras.size - comuns) >= 0.6) pares.push([a.r, b.r]);
  }));
  return pares;
}

// ---------- Números ----------

const media = notas => (notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null);

/** Cada vistoria conta com as perguntas da versão em que foi feita: `itensDe` recebe o checklist dela. */
function mediaDe(registros, itensDe) {
  const notas = registros.map(r => indiceDe(itensDe(checklistDaVistoria(r)), r.respostas).nota).filter(n => n !== null);
  return { media: media(notas), n: notas.length };
}

const doPior = (a, b) => (a.media ?? 11) - (b.media ?? 11);

const comparavel = versao => String(versao || '1.0').split('.').map(Number);

/** Checklists usados nas vistorias, do mais novo ao mais antigo. */
function checklistsDe(registros) {
  return [...new Set(registros.map(checklistDaVistoria))]
    .sort((a, b) => comparavel(b.versao)[0] - comparavel(a.versao)[0] || comparavel(b.versao)[1] - comparavel(a.versao)[1]);
}

/** Junta por código, ficando com o nome e o texto da versão mais nova. */
function unir(checklists, listaDe) {
  const porId = new Map();
  checklists.forEach(c => listaDe(c).forEach(x => { if (!porId.has(x.id)) porId.set(x.id, { ...x, numero: c.numeroItem(x) }); }));
  return [...porId.values()];
}

export function analisar(registros) {
  const checklists = checklistsDe(registros);
  const notas = registros.map(r => indiceDe(checklistDaVistoria(r).ITENS_TECNICOS, r.respostas).nota).filter(n => n !== null);
  const rotulos = notas.map(n => classificarNota(n).rotulo);

  return {
    total: registros.length,
    media: media(notas),
    faixas: FAIXAS.map(f => ({ rotulo: f.rotulo, cor: f.dot, n: rotulos.filter(x => x === f.rotulo).length })),
    secoes: unir(checklists, c => c.SECOES).map(s => ({ id: s.id, nome: s.nome, ...mediaDe(registros, c => c.ITENS_POR_SECAO[s.id] ?? []) })).sort(doPior),
    itens: unir(checklists, c => c.ITENS_TECNICOS).map(item => {
      const conta = valor => registros.filter(r => r.respostas?.[item.id] === valor).length;
      const nao = conta('nao_conforme');
      const aplicaveis = nao + conta('conforme');
      return { id: item.id, numero: item.numero, pergunta: item.pergunta, nao, aplicaveis, pct: aplicaveis ? (nao / aplicaveis) * 100 : 0 };
    }).filter(i => i.nao > 0).sort((a, b) => b.pct - a.pct || b.nao - a.nao || a.numero - b.numero),
  };
}

/** IAA médio por cidade, rede ou nível. Escola com dois níveis entra nos dois. */
export function comparar(registros, dimensao) {
  return opcoesDe(registros, dimensao)
    .map(o => ({ ...o, ...mediaDe(recortar(registros, { [dimensao]: o.chave }), c => c.ITENS_TECNICOS) }))
    .sort(doPior);
}

const decimal = n => (n === null ? '' : n.toFixed(2).replace('.', ','));

export function analiseParaCsv(registros) {
  const a = analisar(registros);
  const linhas = [
    ['bloco', 'nome', 'iaaMedio', 'porcentagemNao', 'quantidade', 'base'],
    ['Geral', 'IAA médio', decimal(a.media), '', '', a.total],
    ...a.faixas.map(f => ['Faixa', f.rotulo, '', '', f.n, a.total]),
    ...a.secoes.map(s => ['Categoria', s.nome, decimal(s.media), '', '', s.n]),
    ...Object.entries(DIMENSOES).flatMap(([d, nome]) => comparar(registros, d).map(g => [nome, g.rotulo, decimal(g.media), '', '', g.n])),
    ...a.itens.map(i => ['Item', `${i.numero}. ${i.pergunta}`, '', decimal(i.pct), i.nao, i.aplicaveis]),
  ];
  return '\uFEFF' + linhas.map(l => l.map(celula).join(';')).join('\r\n') + '\r\n';
}
