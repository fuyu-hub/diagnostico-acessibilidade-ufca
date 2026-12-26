// Checklist por versão (Escopo 10, etapa 2). Cada vistoria usa sempre a versão em que começou:
// telas, relatórios e coleta pegam os itens por `checklistDaVistoria`, nunca de uma lista global.
import dados from './checklist.json';
import { listarFotos } from './fotos.js';

const VALORES_NEGATIVOS = ['nao', 'nao-conforme', 'nao-aplica'];

/**
 * Monta um checklist a partir do conteúdo `{ secoes, itens }` de uma versão.
 * O `id` de item e de seção é permanente; a ordem e o número exibido podem mudar entre versões.
 */
export function criarChecklist(conteudo, versao) {
  const SECOES = conteudo.secoes;
  const ITENS_POR_SECAO = Object.fromEntries(SECOES.map(s => [s.id, conteudo.itens.filter(i => i.secaoId === s.id)]));
  // Na ordem das seções: a posição nesta lista é o número usado na rota do item
  const TODOS_ITENS = SECOES.flatMap(s => ITENS_POR_SECAO[s.id]);
  const ITENS_POR_ID = Object.fromEntries(TODOS_ITENS.map(item => [item.id, item]));
  // Sem as triagens: são os que contam no índice
  const ITENS_TECNICOS = TODOS_ITENS.filter(i => i.tipo === 'tecnico');
  const NUMERO_TECNICO = new Map(ITENS_TECNICOS.map((item, i) => [item.id, i + 1]));

  /** Número que a pessoa vê no item ("Item 6 de 179"); triagens não têm número. */
  const numeroItem = item => NUMERO_TECNICO.get(item?.id) ?? null;

  /** Como chamar um item na tela: pelo número oficial, ou como triagem, que não tem número. */
  const rotuloItem = item => (numeroItem(item) ? `Item ${numeroItem(item)}` : `Triagem${item?.subgrupo ? ` de ${item.subgrupo}` : ''}`);

  /**
   * Progresso de uma vistoria e posição, na lista completa, do próximo item sem resposta, triagens incluídas.
   * Devolve -1 quando não resta item técnico: uma triagem sobrando não impede ver o resultado.
   */
  function resumoProgresso(respostas = {}) {
    const total = ITENS_TECNICOS.length;
    const respondidos = ITENS_TECNICOS.filter(item => respostas[item.id]?.valor).length;
    const restaTecnico = ITENS_TECNICOS.some(item => !respostas[item.id]?.valor);
    const pendente = restaTecnico ? TODOS_ITENS.find(item => !respostas[item.id]?.valor) : null;

    return {
      total,
      respondidos,
      pct: total > 0 ? Math.round((respondidos / total) * 100) : 0,
      proximoIndice: pendente ? TODOS_ITENS.findIndex(i => i.id === pendente.id) : -1,
    };
  }

  // Itens ligados a mais de uma triagem (dependeDe em lista): os corrimãos de escada e rampa externas
  const itensConjuntos = triagemId => TODOS_ITENS.filter(i => Array.isArray(i.dependeDe) && i.dependeDe.includes(triagemId));

  /** Itens ligados a várias triagens que saem junto com esta: só quando todas as outras já são negativas. */
  function conjuntosQueFecham(triagem, respostas) {
    return itensConjuntos(triagem?.id)
      .filter(i => i.dependeDe.every(id => id === triagem.id || VALORES_NEGATIVOS.includes(respostas[id]?.valor)))
      .map(i => i.id);
  }

  /**
   * Todos os itens abaixo de uma triagem, incluindo os de triagens aninhadas,
   * cada um com a triagem que o controla diretamente.
   */
  function dependentesEmCascata(triagem, respostas = {}) {
    return [...(triagem?.dependentes || []), ...conjuntosQueFecham(triagem, respostas)].flatMap(depId => [
      { id: depId, origemTriagem: triagem.id },
      ...dependentesEmCascata(ITENS_POR_ID[depId], respostas),
    ]);
  }

  /**
   * Itens abaixo da triagem com registros que uma resposta negativa apagaria.
   * Um N/A sem observação nem foto não conta: o resultado da cascata seria o mesmo.
   */
  function dependentesComDados(triagem, respostas = {}) {
    return dependentesEmCascata(triagem, respostas).map(dep => dep.id).filter(id => {
      const resp = respostas[id];
      return resp && ((resp.valor && resp.valor !== 'nao-aplica') || resp.obs || listarFotos(resp).length > 0);
    });
  }

  /**
   * Itens a limpar quando uma triagem deixa de ser negativa, incluindo os de triagens aninhadas.
   * Vistorias salvas antes de a marca `automatico` ser persistida não a têm: nelas, um N/A sem
   * observação nem foto sob uma triagem negativa é tratado como automático.
   */
  function dependentesParaLimpar(triagem, respostas = {}) {
    const valorTriagem = respostas[triagem?.id]?.valor;
    const triagemNegativa = VALORES_NEGATIVOS.includes(valorTriagem);
    const diretos = triagem?.dependentes || [];
    const conjuntos = itensConjuntos(triagem?.id).map(i => i.id);
    const limpar = [];

    for (const depId of [...diretos, ...conjuntos]) {
      const resp = respostas[depId];
      const automatica = resp?.automatico || resp?.alternativas?.some(a => a.automatico) ||
        (triagemNegativa && diretos.includes(depId) && resp?.valor === 'nao-aplica' && !resp.obs && listarFotos(resp).length === 0);
      if (automatica) {
        limpar.push(depId, ...dependentesParaLimpar(ITENS_POR_ID[depId], respostas));
      }
    }
    return limpar;
  }

  /**
   * Retorna a lista de critérios técnicos aplicáveis a uma vistoria com base na triagem
   */
  function criteriosAplicaveis(triagem = {}, respostas = {}) {
    return ITENS_TECNICOS.filter(item => {
      // Regra de aplicabilidade: permite regras condicionais futuras ou ativas de triagem
      return true;
    });
  }

  /**
   * Calcula o status canônico da vistoria ('rascunho' | 'em_andamento' | 'concluida')
   * conforme especificado no Escopo 1 (§2.1 e §7.1)
   */
  function calcularStatusVistoria(respostas = {}, triagem = {}) {
    const aplicaveis = criteriosAplicaveis(triagem, respostas);
    if (!aplicaveis || aplicaveis.length === 0) return 'rascunho';

    let respondidos = 0;
    let pendentes = 0;

    for (const item of aplicaveis) {
      const resp = respostas[item.id] || respostas[String(item.id)];
      const val = resp ? (typeof resp === 'object' ? (resp.resposta || resp.valor) : resp) : null;
      if (val !== null && val !== undefined && val !== '') {
        respondidos++;
      } else {
        pendentes++;
      }
    }

    if (respondidos === 0) return 'rascunho';
    if (pendentes === 0) return 'concluida';
    return 'em_andamento';
  }

  return {
    versao,
    SECOES,
    TODOS_ITENS,
    ITENS_POR_ID,
    ITENS_POR_SECAO,
    ITENS_TECNICOS,
    numeroItem,
    rotuloItem,
    resumoProgresso,
    dependentesEmCascata,
    dependentesComDados,
    dependentesParaLimpar,
    calcularStatusVistoria,
  };
}

/** Versão que vai dentro do app: funciona sem internet e vale para as vistorias já existentes. */
export const CHECKLIST_PADRAO = criarChecklist(dados, '1.0');

const versoes = new Map([[CHECKLIST_PADRAO.versao, CHECKLIST_PADRAO]]);

/** Acrescenta uma versão publicada às que o app conhece. Uma versão já conhecida nunca é trocada. */
export function registrarChecklist(conteudo, versao) {
  if (!versoes.has(versao)) versoes.set(versao, criarChecklist(conteudo, versao));
  return versoes.get(versao);
}

let atual = CHECKLIST_PADRAO;

/** Versão usada em vistorias novas. */
export const checklistAtual = () => atual;

/** Passa a usar uma versão já registrada nas próximas vistorias. */
export function definirChecklistAtual(versao) {
  atual = versoes.get(versao) ?? atual;
}

// Versão que o aparelho ainda não tem: melhor não mostrar nada do que as perguntas de outra versão
const AUSENTE = criarChecklist({ secoes: [], itens: [] }, null);
const versaoDe = vistoria => vistoria?.versaoChecklist || CHECKLIST_PADRAO.versao;

/** O aparelho já tem o checklist desta vistoria? */
export const temChecklist = vistoria => versoes.has(versaoDe(vistoria));

/** Checklist da versão em que a vistoria começou. O objeto é sempre o mesmo para a mesma versão. */
export const checklistDaVistoria = vistoria => versoes.get(versaoDe(vistoria)) ?? AUSENTE;
