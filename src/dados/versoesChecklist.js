// Versões do checklist publicadas pela equipe (Escopo 10, etapa 2b).
//
//   checklist_publicado/atual    versao, formato, resumo, publicadaEm, historico (da mais nova à mais antiga)
//   checklist_versoes/{versao}   conteudo (JSON em texto), que nunca muda depois de publicado
//   checklist_imagens/{nome}     imagem enviada pelo painel, em base64
//
// O app lê só o `atual`, pequeno, e baixa o conteúdo quando a versão é nova. O que foi baixado fica
// no aparelho: sem internet, tudo segue com o que já se tem, e a versão 1.0 vai dentro do app.
import { get, set, entries, createStore } from 'idb-keyval';
import { ehImagemPropria, imagemPublicada, registrarImagem } from './imagensPublicadas.js';
import { checklistAtual, definirChecklistAtual, registrarChecklist, temChecklist } from './checklist.js';
import { problemasDoChecklist } from './validarChecklist.js';
import { lerDocumentoPublico } from './nuvem.js';

// Formato mais novo que este app entende. Uma versão que exija mais fica de fora até o app ser atualizado.
// 1: conteúdo inicial. 2: imagens enviadas pelo painel.
export const FORMATO = 2;

const CHAVE_ATUAL = 'atual';
const PREFIXO = 'versao:';
const PREFIXO_IMAGEM = 'imagem:';
const versaoValida = v => typeof v === 'string' && /^\d+\.\d+$/.test(v);

let publicacao = null;

/** O que a equipe publicou por último e este aparelho já usa; `null` se ainda é a versão do app. */
export const publicacaoAtual = () => publicacao;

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

// Imagens que faltam das versões em uso: uma falha não impede o checklist, e é tentada de novo depois
const imagensFaltando = new Set();

async function completarImagens(ler, guarda) {
  await Promise.all([...imagensFaltando].map(async nome => {
    try {
      const doc = await ler(`checklist_imagens/${nome}`);
      if (!doc || !registrarImagem(nome, doc.dados)) throw new Error('imagem ausente ou inválida');
      imagensFaltando.delete(nome);
      await guarda.gravar(PREFIXO_IMAGEM + nome, doc.dados);
    } catch (err) {
      console.warn(`Imagem ${nome} por baixar:`, err);
    }
  }));
}

function anotarImagens(conteudo) {
  conteudo.itens.filter(i => ehImagemPropria(i.imagem) && !imagemPublicada(i.imagem)).forEach(i => imagensFaltando.add(i.imagem));
}

/** Ao abrir o app: recupera o que já foi baixado, antes de mostrar as vistorias. */
export async function carregarVersoesGuardadas(guarda = armazem) {
  try {
    const guardadas = await guarda.todas();
    for (const [chave, dados] of guardadas) {
      if (String(chave).startsWith(PREFIXO_IMAGEM)) registrarImagem(String(chave).slice(PREFIXO_IMAGEM.length), dados);
    }
    for (const [chave, conteudo] of guardadas) {
      if (!String(chave).startsWith(PREFIXO)) continue;
      const versao = String(chave).slice(PREFIXO.length);
      try {
        registrarSeValido(conteudo, versao);
        anotarImagens(conteudo);
      } catch (err) {
        console.warn('Versão guardada do checklist ignorada:', err);
      }
    }
    const atual = await guarda.ler(CHAVE_ATUAL);
    if (atual && temChecklist({ versaoChecklist: atual.versao })) {
      definirChecklistAtual(atual.versao);
      publicacao = atual;
    }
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
    anotarImagens(conteudo);
    await completarImagens(ler, guarda);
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
  await completarImagens(ler, guarda);
  if (!atual || atual.formato > FORMATO || atual.versao === checklistAtual().versao) return null;
  await garantirVersao(atual.versao, { ler, guarda });
  definirChecklistAtual(atual.versao);
  publicacao = atual;
  await guarda.gravar(CHAVE_ATUAL, atual).catch(err => console.warn('Versão atual do checklist não guardada:', err));
  return atual;
}

// ---------- Aviso de mudanças ----------

const CHAVE_VISTO = 'ufca:checklistVisto:v1';

/** Mudanças publicadas, da mais nova à mais antiga: [{ versao, resumo, publicadaEm }]. */
export function historicoDoChecklist(atual = publicacao) {
  if (!atual) return [];
  const lista = Array.isArray(atual.historico) ? atual.historico.filter(h => h?.versao) : [];
  return lista.length > 0 ? lista : [atual];
}

/** O que mudou depois da última versão que a pessoa viu. */
export function novidadesDesde(visto, atual = publicacao) {
  const historico = historicoDoChecklist(atual);
  const posicao = historico.findIndex(h => h.versao === visto);
  return posicao === -1 ? historico : historico.slice(0, posicao);
}

export function lerVersaoVista() {
  try {
    return localStorage.getItem(CHAVE_VISTO);
  } catch {
    return null;
  }
}

export function registrarVersaoVista(versao) {
  try {
    localStorage.setItem(CHAVE_VISTO, versao);
  } catch (err) {
    console.warn('Não foi possível registrar o aviso do checklist:', err);
  }
}
