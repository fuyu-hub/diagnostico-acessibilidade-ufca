// Confere o conteúdo `{ secoes, itens }` de uma versão antes de o app usá-la (ou o painel publicá-la).

const idValido = id => Number.isInteger(id) && id > 0;
const texto = v => typeof v === 'string' && v.trim() !== '';
const lista = v => (v === null || v === undefined ? [] : [].concat(v));

/** Problemas encontrados, em frases para mostrar a quem edita. Lista vazia: conteúdo válido. */
export function problemasDoChecklist(conteudo) {
  const { secoes, itens } = conteudo ?? {};
  if (!Array.isArray(secoes) || !Array.isArray(itens)) return ['O conteúdo não tem as listas de seções e itens.'];

  const problemas = [];
  const secaoIds = new Set();
  for (const s of secoes) {
    if (!idValido(s?.id)) problemas.push('Há uma seção sem código válido.');
    else if (secaoIds.has(s.id)) problemas.push(`O código de seção ${s.id} está repetido.`);
    secaoIds.add(s?.id);
    if (!texto(s?.nome)) problemas.push(`A seção ${s?.id} está sem nome.`);
    if (!itens.some(i => i?.secaoId === s?.id)) problemas.push(`A seção ${s?.nome || s?.id} está vazia.`);
  }

  const porId = new Map();
  for (const i of itens) {
    if (!idValido(i?.id)) {
      problemas.push('Há uma pergunta sem código válido.');
      continue;
    }
    if (porId.has(i.id)) problemas.push(`O código de pergunta ${i.id} está repetido.`);
    porId.set(i.id, i);
    if (!texto(i.pergunta)) problemas.push(`A pergunta ${i.id} está sem texto.`);
    if (!['tecnico', 'triagem'].includes(i.tipo)) problemas.push(`A pergunta ${i.id} tem um tipo desconhecido.`);
    if (!secaoIds.has(i.secaoId)) problemas.push(`A pergunta ${i.id} está em uma seção que não existe.`);
    if (i.imagem && !/^[\w-]+\.(svg|png|webp)$/.test(i.imagem)) problemas.push(`A imagem da pergunta ${i.id} tem um nome inválido.`);
  }
  if (!itens.some(i => i?.tipo === 'tecnico')) problemas.push('O checklist não tem nenhuma pergunta que conte na nota.');

  for (const i of porId.values()) {
    for (const id of lista(i.dependeDe)) {
      if (porId.get(id)?.tipo !== 'triagem') problemas.push(`A pergunta ${i.id} depende de uma triagem que não existe (${id}).`);
    }
    for (const id of lista(i.dependentes)) {
      if (!porId.has(id)) problemas.push(`A triagem ${i.id} controla uma pergunta que não existe (${id}).`);
    }
    if (i.tipo !== 'triagem' && lista(i.dependentes).length > 0) problemas.push(`A pergunta ${i.id} controla outras sem ser triagem.`);
  }

  // Uma triagem que chega a si mesma faria a cascata não terminar
  const controlados = id => [...lista(porId.get(id)?.dependentes), ...[...porId.values()].filter(i => lista(i.dependeDe).includes(id)).map(i => i.id)];
  const pronto = new Set();
  const emCirculo = (id, caminho) => {
    if (caminho.has(id)) return true;
    if (pronto.has(id)) return false;
    const achou = controlados(id).some(d => emCirculo(d, new Set([...caminho, id])));
    pronto.add(id);
    return achou;
  };
  for (const i of porId.values()) {
    if (i.tipo === 'triagem' && !pronto.has(i.id) && emCirculo(i.id, new Set())) problemas.push(`A triagem ${i.id} depende de si mesma.`);
  }
  return problemas;
}
