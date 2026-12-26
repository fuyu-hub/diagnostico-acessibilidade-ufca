// Histórico das edições do checklist: o que mudou entre dois conteúdos, quando, e como desfazer
// uma mudança só. Funções puras, testadas em src/testes/historico.test.js.
import {
  CAMPOS, gruposDaSecao, mudarItem, mudarSecao, nomeDaSecao, normalizar, removerSecao, renomearGrupo, restaurarItem, triagensDe,
} from './edicao.js';

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const valor = v => (Array.isArray(v) ? [...v].sort() : v || null);
const ids = lista => lista.map(x => x.id);
const comuns = (lista, outra) => { const s = new Set(outra); return lista.filter(x => s.has(x)); };
const itensDe = (c, secaoId, grupo) => c.itens.filter(i => i.secaoId === secaoId && i.subgrupo === grupo);

/** Grupos que só trocaram de nome: { secaoId, de, para }. Um grupo que recebeu ou perdeu perguntas não conta. */
function gruposRenomeados(antes, depois) {
  return antes.secoes.filter(s => depois.secoes.some(d => d.id === s.id)).flatMap(s => {
    const velhos = gruposDaSecao(antes, s.id);
    const novos = gruposDaSecao(depois, s.id);
    return velhos.filter(g => !novos.includes(g)).flatMap(de => {
      const ficaram = itensDe(antes, s.id, de).map(i => depois.itens.find(d => d.id === i.id)).filter(Boolean);
      const para = ficaram[0]?.subgrupo;
      const mesmo = ficaram.length > 0 && !velhos.includes(para) && ficaram.every(i => i.secaoId === s.id && i.subgrupo === para);
      return mesmo ? [{ secaoId: s.id, de, para }] : [];
    });
  });
}

/**
 * Lista de mudanças de `antes` para `depois`, na ordem do checklist. `chave` identifica cada uma:
 * é ela que liga a mudança ao registro de quando foi feita.
 */
export function listarMudancas(antes, depois) {
  const velhos = new Map(antes.itens.map(i => [i.id, i]));
  const novos = new Map(depois.itens.map(i => [i.id, i]));
  const secoesVelhas = new Map(antes.secoes.map(s => [s.id, s]));
  const secoesNovas = new Map(depois.secoes.map(s => [s.id, s]));
  const renomeados = gruposRenomeados(antes, depois);
  const nomeNovo = (secaoId, grupo) => renomeados.find(r => r.secaoId === secaoId && r.de === grupo)?.para ?? grupo;
  const lista = [];

  depois.itens.forEach(i => {
    const velho = velhos.get(i.id);
    if (!velho) {
      lista.push({ chave: `item:${i.id}`, tipo: 'criada', id: i.id, secaoId: i.secaoId, grupo: i.subgrupo, depois: i, campos: [] });
      return;
    }
    // Perder a triagem porque ela foi retirada é efeito daquela mudança, e não outra
    const base = { ...velho, subgrupo: nomeNovo(velho.secaoId, velho.subgrupo), dependeDe: triagensDe(velho).filter(id => novos.has(id)) };
    base.dependeDe = base.dependeDe.length > 1 ? base.dependeDe : base.dependeDe[0] ?? null;
    const campos = Object.keys(CAMPOS).filter(k => !igual(valor(i[k]), valor(base[k])));
    if (campos.length) lista.push({ chave: `item:${i.id}`, tipo: 'alterada', id: i.id, secaoId: i.secaoId, grupo: i.subgrupo, antes: velho, depois: i, campos });
  });
  antes.itens.filter(i => !novos.has(i.id)).forEach(i => {
    lista.push({ chave: `item:${i.id}`, tipo: 'retirada', id: i.id, secaoId: i.secaoId, grupo: i.subgrupo, antes: i, campos: [] });
  });

  depois.secoes.forEach(s => {
    const velha = secoesVelhas.get(s.id);
    if (!velha) {
      lista.push({ chave: `secao:${s.id}`, tipo: 'secao', acao: 'criada', secaoId: s.id, depois: nomeDaSecao(s) });
      return;
    }
    if (nomeDaSecao(velha) !== nomeDaSecao(s)) lista.push({ chave: `secao:${s.id}`, tipo: 'secao', acao: 'renomeada', secaoId: s.id, antes: nomeDaSecao(velha), depois: nomeDaSecao(s) });
    if ((velha.categoria || '') !== (s.categoria || '')) lista.push({ chave: `relatorio:${s.id}`, tipo: 'secao', acao: 'relatorio', secaoId: s.id, antes: velha.categoria || nomeDaSecao(velha), depois: s.categoria || nomeDaSecao(s) });
  });
  antes.secoes.filter(s => !secoesNovas.has(s.id)).forEach(s => lista.push({ chave: `secao:${s.id}`, tipo: 'secao', acao: 'removida', secaoId: s.id, antes: nomeDaSecao(s) }));
  renomeados.forEach(r => lista.push({ chave: `grupo:${r.secaoId}:${r.de}`, tipo: 'secao', acao: 'grupo', secaoId: r.secaoId, grupo: r.para, antes: r.de, depois: r.para }));

  const deOrdem = (chave, acao, extra, a, b) => {
    const x = comuns(a, b);
    const y = comuns(b, a);
    if (!igual(x, y)) lista.push({ chave, tipo: 'ordem', acao, ...extra, antes: x, depois: y });
  };
  deOrdem('ordem:secoes', 'secoes', {}, ids(antes.secoes), ids(depois.secoes));
  depois.secoes.filter(s => secoesVelhas.has(s.id)).forEach(s => {
    const gruposVelhos = gruposDaSecao(antes, s.id);
    const gruposNovos = gruposDaSecao(depois, s.id);
    deOrdem(`ordem:grupos:${s.id}`, 'grupos', { secaoId: s.id }, gruposVelhos.map(g => nomeNovo(s.id, g)), gruposNovos);
    gruposVelhos.forEach(g => {
      const agora = nomeNovo(s.id, g);
      deOrdem(`ordem:itens:${s.id}:${g}`, 'itens', { secaoId: s.id, grupo: agora }, ids(itensDe(antes, s.id, g)), ids(itensDe(depois, s.id, agora)));
    });
  });
  return lista;
}

export const TIPOS = { alterada: 'Alterada', criada: 'Criada', retirada: 'Retirada', secao: 'Seção ou grupo', ordem: 'Ordem' };

// ---------- Registro de quando cada edição foi feita ----------

export const LIMITE_EDICOES = 300; // com títulos de até 120 letras, cabe no limite de firestore.rules
const JUNTAR = 30 * 60 * 1000; // edições seguidas da mesma coisa viram uma só

/**
 * Acrescenta ao registro o que mudou de `antes` para `depois`, comparando sempre com o rascunho
 * anterior. Cada entrada: { quando, chave, tipo, acao, campos, titulo }.
 */
export function registrarEdicoes(edicoes, antes, depois, quando = new Date().toISOString()) {
  const lista = [...edicoes];
  listarMudancas(antes, depois).forEach(m => {
    const volta = m.tipo === 'criada' && antes.arquivados?.some(i => i.id === m.id);
    const nova = { quando, chave: m.chave, tipo: volta ? 'restaurada' : m.tipo, titulo: tituloDaMudanca(m, depois).slice(0, 120) };
    if (m.acao) nova.acao = m.acao;
    if (m.campos?.length) nova.campos = m.campos;
    const k = lista.findLastIndex(e => e.chave === m.chave);
    const ultima = lista[k];
    const segue = ultima && Date.parse(quando) - Date.parse(ultima.quando) < JUNTAR;
    if (segue && ultima.tipo === nova.tipo) {
      lista.splice(k, 1);
      lista.push({ ...nova, ...(nova.campos && { campos: [...new Set([...(ultima.campos ?? []), ...nova.campos])] }) });
    } else if (segue && ultima.tipo === 'criada' && nova.tipo === 'alterada') {
      // Escrever a pergunta recém-criada ainda é criá-la
      lista.splice(k, 1);
      lista.push({ ...ultima, quando, titulo: nova.titulo });
    } else {
      lista.push(nova);
    }
  });
  return lista.slice(-LIMITE_EDICOES);
}

/** Momento da última edição de uma mudança, ou '' se ela é anterior ao registro. */
export const quandoFoi = (edicoes, chave) => edicoes.findLast(e => e.chave === chave)?.quando ?? '';

const curto = s => (String(s ?? '').trim().replace(/\s+/g, ' ') || 'Sem texto');

export function tituloDaMudanca(m, conteudo) {
  const secao = nomeDaSecao(conteudo.secoes.find(s => s.id === m.secaoId));
  if (['criada', 'alterada', 'retirada'].includes(m.tipo)) return curto((m.depois ?? m.antes).pergunta);
  if (m.tipo === 'secao') {
    return {
      criada: `Seção nova: ${m.depois}`, removida: `Seção removida: ${m.antes}`, renomeada: `Seção renomeada: ${m.depois}`,
      relatorio: `Nome nos relatórios: ${m.depois}`, grupo: `Grupo renomeado: ${m.depois}`,
    }[m.acao];
  }
  return { secoes: 'Ordem das seções', grupos: `Ordem dos grupos de ${secao}`, itens: `Ordem das perguntas de ${m.grupo}` }[m.acao];
}

// ---------- Desfazer uma mudança ----------

/** Põe os elementos que existem em `modelo` na ordem dele, nos mesmos lugares; os outros não saem de onde estão. */
function naOrdem(lista, modelo, id = x => x) {
  const fila = modelo.map(m => lista.find(x => id(x) === m)).filter(x => x !== undefined);
  const conhecidos = new Set(fila);
  return lista.map(x => (conhecidos.has(x) ? fila.shift() : x));
}

const ordenarGrupo = (c, publicado, secaoId, grupo, grupoAntes = grupo) => {
  const doGrupo = naOrdem(itensDe(c, secaoId, grupo), ids(itensDe(publicado, secaoId, grupoAntes)), i => i.id);
  return normalizar({ ...c, itens: c.itens.map(i => (i.secaoId === secaoId && i.subgrupo === grupo ? doGrupo.shift() : i)) });
};

/** Leva uma pergunta de volta ao lugar que tinha na versão publicada: depois da vizinha de cima. */
function recolocar(c, publicado, item) {
  const irmaos = ids(itensDe(publicado, item.secaoId, item.subgrupo));
  const acima = irmaos.slice(0, irmaos.indexOf(item.id)).reverse();
  const outros = c.itens.filter(i => i.id !== item.id);
  const grupo = outros.filter(i => i.secaoId === item.secaoId && i.subgrupo === item.subgrupo);
  const vizinha = acima.map(id => grupo.find(i => i.id === id)).find(Boolean);
  const pos = vizinha ? outros.indexOf(vizinha) + 1 : grupo.length ? outros.indexOf(grupo[0]) : outros.length;
  return normalizar({ ...c, itens: [...outros.slice(0, pos), item, ...outros.slice(pos)] });
}

/**
 * Desfaz só uma mudança do rascunho. Devolve { conteudo } ou { erro }, com o motivo para quem edita.
 */
export function desfazer(conteudo, publicado, m) {
  const nomeAtual = (secaoId, grupo) => gruposRenomeados(publicado, conteudo).find(r => r.secaoId === secaoId && r.de === grupo)?.para ?? grupo;
  const semSecao = id => !conteudo.secoes.some(s => s.id === id);
  const FALTA_SECAO = { erro: 'A seção onde ela ficava foi removida. Desfaça antes a remoção da seção.' };

  if (m.tipo === 'alterada') {
    const mudouLugar = m.campos.includes('secaoId') || m.campos.includes('subgrupo');
    const campos = Object.fromEntries(m.campos.map(k => [k, m.antes[k]]));
    if (!mudouLugar) return { conteudo: mudarItem(conteudo, m.id, campos) };
    if (semSecao(m.antes.secaoId)) return FALTA_SECAO;
    const item = { ...conteudo.itens.find(i => i.id === m.id), ...campos, secaoId: m.antes.secaoId, subgrupo: nomeAtual(m.antes.secaoId, m.antes.subgrupo) };
    return { conteudo: recolocar(conteudo, publicado, item) };
  }
  if (m.tipo === 'criada') return { conteudo: normalizar({ ...conteudo, itens: conteudo.itens.filter(i => i.id !== m.id) }) };
  if (m.tipo === 'retirada') {
    if (semSecao(m.secaoId)) return FALTA_SECAO;
    const volta = conteudo.arquivados.some(i => i.id === m.id) ? restaurarItem(conteudo, m.id) : { ...conteudo, itens: [...conteudo.itens, m.antes] };
    const item = { ...m.antes, subgrupo: nomeAtual(m.secaoId, m.antes.subgrupo) };
    // Ao arquivar uma triagem, as perguntas dela ficam soltas: a ligação volta junto
    const presas = new Set(publicado.itens.filter(i => triagensDe(i).includes(m.id)).map(i => i.id));
    const itens = volta.itens.map(i => (i.id === m.id ? item : presas.has(i.id) ? { ...i, dependeDe: [...new Set([...triagensDe(i), m.id])] } : i));
    return { conteudo: recolocar({ ...volta, itens }, publicado, item) };
  }
  if (m.tipo === 'secao') {
    if (m.acao === 'renomeada') return { conteudo: mudarSecao(conteudo, m.secaoId, { nome: m.antes }) };
    if (m.acao === 'relatorio') return { conteudo: mudarSecao(conteudo, m.secaoId, { categoria: publicado.secoes.find(s => s.id === m.secaoId).categoria }) };
    if (m.acao === 'grupo') return { conteudo: renomearGrupo(conteudo, m.secaoId, m.depois, m.antes) };
    if (m.acao === 'criada') {
      if (conteudo.itens.some(i => i.secaoId === m.secaoId)) return { erro: 'Esta seção tem perguntas. Mova ou arquive as perguntas antes de desfazer.' };
      return { conteudo: removerSecao(conteudo, m.secaoId) };
    }
    const secoes = [...conteudo.secoes];
    const posicao = publicado.secoes.findIndex(s => s.id === m.secaoId);
    secoes.splice(posicao, 0, publicado.secoes[posicao]);
    return { conteudo: normalizar({ ...conteudo, secoes }) };
  }
  if (m.acao === 'secoes') return { conteudo: normalizar({ ...conteudo, secoes: naOrdem(conteudo.secoes, ids(publicado.secoes), s => s.id) }) };
  if (m.acao === 'grupos') {
    const grupos = naOrdem(gruposDaSecao(conteudo, m.secaoId), m.antes);
    return { conteudo: normalizar({ ...conteudo, itens: [...conteudo.itens.filter(i => i.secaoId !== m.secaoId), ...grupos.flatMap(g => itensDe(conteudo, m.secaoId, g))] }) };
  }
  const grupoAntes = gruposRenomeados(publicado, conteudo).find(r => r.secaoId === m.secaoId && r.para === m.grupo)?.de ?? m.grupo;
  return { conteudo: ordenarGrupo(conteudo, publicado, m.secaoId, m.grupo, grupoAntes) };
}

// ---------- Texto: o que saiu e o que entrou ----------

/** Compara palavra por palavra. Devolve { antes, depois }, cada um como [{ texto, mudou }]. */
export function compararTexto(antes, depois) {
  const a = String(antes ?? '').match(/\s+|[^\s]+/g) ?? [];
  const b = String(depois ?? '').match(/\s+|[^\s]+/g) ?? [];
  if (a.length * b.length > 1000000) return { antes: [{ texto: String(antes), mudou: true }], depois: [{ texto: String(depois), mudou: true }] };
  // Maior sequência em comum, de trás para a frente
  const t = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const partes = { antes: [], depois: [] };
  const por = (lado, texto, mudou) => {
    const ultima = partes[lado].at(-1);
    if (ultima?.mudou === mudou) ultima.texto += texto;
    else partes[lado].push({ texto, mudou });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { por('antes', a[i], false); por('depois', b[j], false); i += 1; j += 1; }
    else if (j >= b.length || (i < a.length && t[i + 1][j] >= t[i][j + 1])) { por('antes', a[i], true); i += 1; }
    else { por('depois', b[j], true); j += 1; }
  }
  return { antes: semRetalhos(partes.antes), depois: semRetalhos(partes.depois) };
}

/** Um espaço ou uma palavra curta entre dois trechos marcados entra na marca: lê-se melhor. */
function semRetalhos(partes) {
  return partes.map((p, i) => (!p.mudou && i > 0 && i < partes.length - 1 && p.texto.trim().length < 4 ? { ...p, mudou: true } : p))
    .reduce((l, p) => { if (l.at(-1)?.mudou === p.mudou) l.at(-1).texto += p.texto; else l.push({ ...p }); return l; }, []);
}

// ---------- Vida de uma pergunta ----------

/**
 * O que aconteceu com uma pergunta, da mais nova à mais antiga: rascunho e versões publicadas.
 * `versoes` em qualquer ordem, com `conteudo`.
 */
export function historicoDoItem(id, rascunho, publicado, versoes, atual) {
  const chaveVersao = v => v.versao.split('.').map(Number);
  const ordem = [...versoes].sort((a, b) => chaveVersao(a)[0] - chaveVersao(b)[0] || chaveVersao(a)[1] - chaveVersao(b)[1]);
  const passos = [];
  const doItem = (a, b) => listarMudancas(a, b).find(m => m.chave === `item:${id}`);
  ordem.forEach((v, k) => {
    if (k === 0) {
      if (v.conteudo.itens.some(i => i.id === id)) passos.push({ versao: v.versao, quando: v.publicadaEm, tipo: 'criada' });
      return;
    }
    const m = doItem(ordem[k - 1].conteudo, v.conteudo);
    if (m) passos.push({ versao: v.versao, quando: v.publicadaEm, tipo: m.tipo, mudanca: m, base: ordem[k - 1].versao });
  });
  const m = doItem(publicado, rascunho);
  if (m) passos.push({ rascunho: true, tipo: m.tipo, mudanca: m, base: atual });
  return passos.reverse();
}
