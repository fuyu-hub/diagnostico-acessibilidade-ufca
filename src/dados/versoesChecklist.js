// Versões do checklist publicadas pela equipe (Escopo 10, etapa 2b).
//
//   checklist_publicado/atual    versao, formato, resumo, publicadaEm
//   checklist_versoes/{versao}   conteudo (JSON em texto), que nunca muda depois de publicado
//
// O app lê só o `atual`, pequeno, e baixa o conteúdo quando a versão é nova. O que foi baixado fica
// no aparelho: sem internet, tudo segue com o que já se tem, e a versão 1.0 vai dentro do app.
import { get, set, entries, createStore } from 'idb-keyval';
import { checklistAtual, definirChecklistAtual, registrarChecklist, temChecklist } from './checklist.js';
import { problemasDoChecklist } from './validarChecklist.js';
import { lerDocumentoPublico } from './nuvem.js';

// Muda se o conteúdo passar a exigir algo que os apps antigos não entendem: eles ficam na versão que têm
export const FORMATO = 1;

const CHAVE_ATUAL = 'atual';
const PREFIXO = 'versao:';
const versaoValida = v => typeof v === 'string' && /^\d+\.\d+$/.test(v);

let banco = null;
const armazem = {
  abrir: () => (banco ??= createStore('ufca_checklists_db', 'versoes')),
  ler: chave => get(chave, armazem.abrir()),
  gravar: (chave, valor) => set(chave, valor, armazem.abrir()),
  todas: () => entries(armazem.abrir()),
};

function registrarSeValido(conteudo, versao) {
  const problemas = problemasDoChecklist(conteudo);
  if (problemas.length > 0) throw new Error(`Checklist ${versao} inválido: ${problemas.slice(0, 3).join(' ')}`);
  registrarChecklist(conteudo, versao);
}

/** Ao abrir o app: recupera o que já foi baixado, antes de mostrar as vistorias. */
export async function carregarVersoesGuardadas(guarda = armazem) {
  try {
    for (const [chave, conteudo] of await guarda.todas()) {
      if (!String(chave).startsWith(PREFIXO)) continue;
      const versao = String(chave).slice(PREFIXO.length);
      try {
        registrarSeValido(conteudo, versao);
      } catch (err) {
        console.warn('Versão guardada do checklist ignorada:', err);
      }
    }
    const atual = await guarda.ler(CHAVE_ATUAL);
    if (atual) definirChecklistAtual(atual.versao);
  } catch (err) {
    console.warn('Não foi possível ler as versões guardadas do checklist:', err);
  }
}

const baixando = new Map();

/** Garante que o app tem a versão, baixando se preciso. Falha se não der para obtê-la. */
export function garantirVersao(versao, { ler = lerDocumentoPublico, guarda = armazem } = {}) {
  if (temChecklist({ versaoChecklist: versao })) return Promise.resolve();
  if (!versaoValida(versao)) return Promise.reject(new Error('Esta vistoria usa um checklist que o app não reconhece.'));
  if (baixando.has(versao)) return baixando.get(versao);

  const tarefa = (async () => {
    const doc = await ler(`checklist_versoes/${versao}`);
    if (!doc) throw new Error('O checklist desta vistoria não foi encontrado no servidor.');
    if (doc.formato > FORMATO) throw new Error('O checklist desta vistoria precisa de uma versão mais nova do app. Atualize o app e tente de novo.');
    const conteudo = JSON.parse(doc.conteudo);
    registrarSeValido(conteudo, versao);
    await guarda.gravar(PREFIXO + versao, conteudo).catch(err => console.warn('Checklist baixado, mas não guardado:', err));
  })().finally(() => baixando.delete(versao));
  baixando.set(versao, tarefa);
  return tarefa;
}

/**
 * Procura uma versão nova e passa a usá-la nas próximas vistorias.
 * @returns {Promise<object|null>} o que foi publicado, se mudou; `null` se segue tudo igual
 */
export async function buscarVersaoPublicada({ ler = lerDocumentoPublico, guarda = armazem } = {}) {
  const atual = await ler('checklist_publicado/atual');
  if (!atual || atual.formato > FORMATO || atual.versao === checklistAtual().versao) return null;
  await garantirVersao(atual.versao, { ler, guarda });
  definirChecklistAtual(atual.versao);
  await guarda.gravar(CHAVE_ATUAL, atual).catch(err => console.warn('Versão atual do checklist não guardada:', err));
  return atual;
}
