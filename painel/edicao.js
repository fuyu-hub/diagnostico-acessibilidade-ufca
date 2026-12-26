// Operações de edição do checklist: funções puras, que devolvem sempre um conteúdo novo e arrumado.
//
//   conteudo = { secoes, itens, arquivados, contadores: { item, secao } }
//
// O código (id) de pergunta e de seção é permanente e nunca é reaproveitado: as respostas das
// vistorias estão ligadas a ele. Pergunta retirada vai para `arquivados`, que o app ignora.
import { problemasDoChecklist } from '../src/dados/validarChecklist.js';
import { ehImagemPropria } from '../src/dados/imagensPublicadas.js';

export const LIMITE_CONTEUDO = 900000;

const semNumero = nome => String(nome ?? '').replace(/^\d+\.\s*/, '');
export const nomeDaSecao = secao => semNumero(secao?.nome);
export const triagensDe = item => [].concat(item?.dependeDe ?? []);
const maior = (...ids) => Math.max(0, ...ids.filter(Number.isFinite));

/** Refaz numeração das seções, ordem dos itens (seção, grupo) e a lista de itens de cada triagem. */
export function normalizar(c) {
  const secoes = c.secoes.map((s, i) => ({ ...s, nome: `${i + 1}. ${semNumero(s.nome)}` }));
  const triagens = new Set(c.itens.filter(i => i.tipo === 'triagem').map(i => i.id));

  const itens = secoes.flatMap(s => {
    const grupos = new Map();
    c.itens.filter(i => i.secaoId === s.id).forEach(i => grupos.set(i.subgrupo, [...(grupos.get(i.subgrupo) || []), i]));
    return [...grupos.values()].flat();
  }).map(i => {
    const pais = triagensDe(i).filter(id => triagens.has(id));
    return { ...i, dependeDe: pais.length > 1 ? pais : pais[0] ?? null };
  });

  // Quem depende de uma só triagem fica na lista dela; quem depende de várias só sai quando todas são negativas
  return {
    ...c,
    secoes,
    itens: itens.map(i => (i.tipo === 'triagem' ? { ...i, dependentes: itens.filter(d => d.dependeDe === i.id).map(d => d.id) } : i)),
    arquivados: c.arquivados || [],
    contadores: {
      item: maior(c.contadores?.item, ...c.itens.map(i => i.id), ...(c.arquivados || []).map(i => i.id)),
      secao: maior(c.contadores?.secao, ...c.secoes.map(s => s.id)),
    },
  };
}

const comItens = (c, itens) => normalizar({ ...c, itens });

export const mudarItem = (c, id, campos) => comItens(c, c.itens.map(i => (i.id === id ? { ...i, ...campos } : i)));

/** Troca com o vizinho do mesmo grupo. `passo`: -1 sobe, 1 desce. */
export function moverItem(c, id, passo) {
  const item = c.itens.find(i => i.id === id);
  const grupo = c.itens.filter(i => i.secaoId === item.secaoId && i.subgrupo === item.subgrupo);
  const vizinho = grupo[grupo.indexOf(item) + passo];
  if (!vizinho) return c;
  return comItens(c, c.itens.map(i => (i === item ? vizinho : i === vizinho ? item : i)));
}

/** Leva a pergunta para o fim de outro grupo ou seção. */
export function levarItem(c, id, secaoId, subgrupo) {
  const item = c.itens.find(i => i.id === id);
  if (item.secaoId === secaoId && item.subgrupo === subgrupo) return c;
  return comItens(c, [...c.itens.filter(i => i !== item), { ...item, secaoId, subgrupo }]);
}

export function criarItem(c, { secaoId, subgrupo, tipo = 'tecnico' }) {
  const id = c.contadores.item + 1;
  const item = {
    id, tipo, secaoId, subgrupo, pergunta: '', dependeDe: null, referencia: null, dica: null, comoAveriguar: null, imagem: null,
    ...(tipo === 'triagem' ? { acaoSeNao: 'dependentes_na' } : {}),
  };
  return { conteudo: comItens({ ...c, contadores: { ...c.contadores, item: id } }, [...c.itens, item]), id };
}

export function arquivarItem(c, id) {
  const item = c.itens.find(i => i.id === id);
  return normalizar({ ...c, itens: c.itens.filter(i => i !== item), arquivados: [...c.arquivados, item] });
}

export function restaurarItem(c, id) {
  const item = c.arquivados.find(i => i.id === id);
  const secaoId = c.secoes.some(s => s.id === item.secaoId) ? item.secaoId : c.secoes[0].id;
  return normalizar({ ...c, itens: [...c.itens, { ...item, secaoId }], arquivados: c.arquivados.filter(i => i !== item) });
}

/**
 * O sentido da pergunta mudou: cria outra no mesmo lugar, com código novo, e arquiva a antiga como
 * estava em `original`. Assim a análise não soma respostas a perguntas diferentes.
 */
export function substituirItem(c, id, original) {
  const novoId = c.contadores.item + 1;
  const itens = c.itens.map(i => (i.id === id
    ? { ...i, id: novoId }
    : { ...i, dependeDe: triagensDe(i).map(t => (t === id ? novoId : t)) }));
  return { conteudo: normalizar({ ...c, itens, arquivados: [...c.arquivados, original] }), id: novoId };
}

// ---------- Grupos e seções ----------

export const gruposDaSecao = (c, secaoId) => [...new Set(c.itens.filter(i => i.secaoId === secaoId).map(i => i.subgrupo))];

export function moverGrupo(c, secaoId, subgrupo, passo) {
  const grupos = gruposDaSecao(c, secaoId);
  const de = grupos.indexOf(subgrupo);
  if (!grupos[de + passo]) return c;
  [grupos[de], grupos[de + passo]] = [grupos[de + passo], grupos[de]];
  const daSecao = c.itens.filter(i => i.secaoId === secaoId);
  return comItens(c, [...c.itens.filter(i => i.secaoId !== secaoId), ...grupos.flatMap(g => daSecao.filter(i => i.subgrupo === g))]);
}

export const renomearGrupo = (c, secaoId, de, para) => comItens(c, c.itens.map(i => (
  i.secaoId === secaoId && i.subgrupo === de ? { ...i, subgrupo: para } : i)));

export const mudarSecao = (c, id, campos) => normalizar({ ...c, secoes: c.secoes.map(s => (s.id === id ? { ...s, ...campos } : s)) });

export function moverSecao(c, id, passo) {
  const secoes = [...c.secoes];
  const de = secoes.findIndex(s => s.id === id);
  if (!secoes[de + passo]) return c;
  [secoes[de], secoes[de + passo]] = [secoes[de + passo], secoes[de]];
  return normalizar({ ...c, secoes });
}

export function criarSecao(c, nome) {
  const id = c.contadores.secao + 1;
  return { conteudo: normalizar({ ...c, secoes: [...c.secoes, { id, nome }], contadores: { ...c.contadores, secao: id } }), id };
}

/** Só seção vazia pode ser removida: as perguntas são movidas ou arquivadas antes. */
export const removerSecao = (c, id) => (c.itens.some(i => i.secaoId === id) ? c : normalizar({ ...c, secoes: c.secoes.filter(s => s.id !== id) }));

// ---------- Publicação ----------

/**
 * Prepara um conteúdo (o rascunho, ou o de uma versão antiga que volta) sem perder o que as outras
 * versões criaram: códigos já usados não são reaproveitados, e as perguntas delas ficam arquivadas.
 */
export function juntarHistorico(c, versoes) {
  const base = normalizar(c);
  const conhecidos = new Set([...base.itens, ...base.arquivados].map(i => i.id));
  const perdidos = new Map();
  versoes.forEach(v => [...(v.arquivados || []), ...v.itens].forEach(i => { if (!conhecidos.has(i.id)) perdidos.set(i.id, i); }));
  return normalizar({
    ...base,
    arquivados: [...base.arquivados, ...perdidos.values()],
    contadores: {
      item: maior(base.contadores.item, ...versoes.map(v => v.contadores?.item)),
      secao: maior(base.contadores.secao, ...versoes.map(v => v.contadores?.secao), ...versoes.flatMap(v => v.secoes.map(s => s.id))),
    },
  });
}

export const temImagemPropria = c => c.itens.some(i => ehImagemPropria(i.imagem));

/** O que impede publicar, em frases para quem edita, com o código da pergunta a corrigir: [{ texto, itemId }]. */
export function problemasComAlvo(c, descricaoDaImagem = () => '') {
  const problemas = problemasDoChecklist(c).map(texto => ({ texto, itemId: Number(texto.match(/(?:pergunta|triagem) (\d+)/)?.[1]) || null }));
  const numero = i => `“${String(i.pergunta || '').trim().slice(0, 60) || 'sem texto'}”`;
  for (const i of c.itens) {
    if (i.tipo === 'triagem' && !c.itens.some(d => triagensDe(d).includes(i.id))) problemas.push({ texto: `A triagem ${numero(i)} não controla nenhuma pergunta.`, itemId: i.id });
    if (!String(i.subgrupo ?? '').trim()) problemas.push({ texto: `A pergunta ${numero(i)} está sem grupo.`, itemId: i.id });
    if (i.imagem && !(i.descricaoImagem || descricaoDaImagem(i.imagem) || '').trim()) problemas.push({ texto: `A imagem da pergunta ${numero(i)} está sem descrição.`, itemId: i.id, aba: 'imagem' });
  }
  if (JSON.stringify(c).length > LIMITE_CONTEUDO) problemas.push({ texto: 'O checklist passou do tamanho máximo. Encurte textos ou retire perguntas.', itemId: null });
  return problemas;
}

export const problemasParaPublicar = (...args) => problemasComAlvo(...args).map(p => p.texto);

export const CAMPOS = {
  pergunta: 'Pergunta', dica: 'Dica', comoAveriguar: 'Como verificar', referencia: 'Referência', imagem: 'Imagem',
  descricaoImagem: 'Descrição da imagem', dependeDe: 'Triagem', secaoId: 'Seção', subgrupo: 'Grupo',
};
const valor = v => JSON.stringify(Array.isArray(v) ? [...v].sort() : v || null);

/** Diferenças entre a versão publicada e o rascunho. */
export function comparar(antes, depois) {
  const velhos = new Map(antes.itens.map(i => [i.id, i]));
  const novos = new Map(depois.itens.map(i => [i.id, i]));
  const secoesVelhas = new Map(antes.secoes.map(s => [s.id, s]));
  const emComum = (lista, outro) => lista.map(x => x.id).filter(id => outro.has(id)).join();

  return {
    novas: depois.itens.filter(i => !velhos.has(i.id)),
    arquivadas: antes.itens.filter(i => !novos.has(i.id)),
    alteradas: depois.itens.filter(i => velhos.has(i.id)).map(i => ({
      antes: velhos.get(i.id), depois: i, campos: Object.keys(CAMPOS).filter(k => valor(i[k]) !== valor(velhos.get(i.id)[k])),
    })).filter(x => x.campos.length > 0),
    secoes: [
      ...depois.secoes.filter(s => !secoesVelhas.has(s.id)).map(s => `Seção nova: ${nomeDaSecao(s)}`),
      ...antes.secoes.filter(s => !depois.secoes.some(d => d.id === s.id)).map(s => `Seção removida: ${nomeDaSecao(s)}`),
      ...depois.secoes.filter(s => secoesVelhas.has(s.id) && nomeDaSecao(s) !== nomeDaSecao(secoesVelhas.get(s.id)))
        .map(s => `Seção renomeada: ${nomeDaSecao(secoesVelhas.get(s.id))} → ${nomeDaSecao(s)}`),
      ...depois.secoes.filter(s => secoesVelhas.has(s.id) && (s.categoria || '') !== (secoesVelhas.get(s.id).categoria || ''))
        .map(s => `Nome nos relatórios alterado: ${nomeDaSecao(s)}`),
    ],
    ordemMudou: emComum(antes.itens, novos) !== emComum(depois.itens, velhos)
      || emComum(antes.secoes, new Map(depois.secoes.map(s => [s.id, s]))) !== emComum(depois.secoes, secoesVelhas),
  };
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Texto inicial para o aviso que aparece no app; quem publica pode mudar. */
export function resumoSugerido(d, conteudo) {
  const emSecoes = itens => [...new Set(itens.map(i => nomeDaSecao(conteudo.secoes.find(s => s.id === i.secaoId))).filter(Boolean))].join(', ');
  const com = (...campos) => d.alteradas.filter(a => a.campos.some(c => campos.includes(c)));
  const linhas = [...d.secoes];
  if (d.novas.length) linhas.push(`${plural(d.novas.length, 'pergunta nova', 'perguntas novas')} em ${emSecoes(d.novas)}`);
  if (d.arquivadas.length) linhas.push(`${plural(d.arquivadas.length, 'pergunta retirada', 'perguntas retiradas')}`);
  const texto = com('pergunta');
  if (texto.length) linhas.push(`${plural(texto.length, 'pergunta com texto mais claro', 'perguntas com texto mais claro')}`);
  const apoio = com('dica', 'comoAveriguar', 'referencia');
  if (apoio.length) linhas.push(`Orientações atualizadas em ${plural(apoio.length, 'pergunta', 'perguntas')}`);
  const imagens = com('imagem', 'descricaoImagem');
  if (imagens.length) linhas.push(`Imagens atualizadas em ${plural(imagens.length, 'pergunta', 'perguntas')}`);
  if (com('dependeDe').length) linhas.push('Triagens ajustadas');
  if (d.ordemMudou || com('secaoId', 'subgrupo').length) linhas.push('Ordem das perguntas ajustada');
  return linhas.map(l => `${l}.`).join('\n');
}

/** "1.9" → "1.10". O número nunca volta, nem ao desfazer. */
export function proximaVersao(versoes) {
  const [maiorPar] = versoes.map(v => v.split('.').map(Number)).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  return `${maiorPar[0]}.${maiorPar[1] + 1}`;
}
