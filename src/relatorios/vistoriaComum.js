/* =========================================================================
 * Regras compartilhadas entre a planilha (XLSX) e o relatório (PDF):
 * categorias do modelo, leitura dos dados cadastrais e classificação das respostas.
 * ========================================================================= */

/** Nome da categoria nos relatórios: o do modelo de planilha, ou o da seção sem o número. */
export const categoriaDaSecao = secao => secao.categoria || secao.nome.replace(/^\d+\.\s*/, '');

const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Procura um campo em `dados.todos` (de extrairDadosInstituicao) pelas palavras do rótulo. */
export function campo(dados, ...opcoes) {
  const lista = (dados && dados.todos) || [];
  for (const opcao of opcoes) {
    const palavras = [].concat(opcao).map(norm);
    const achado = lista.find(c => palavras.every(p => norm(c.label).includes(p)));
    if (achado && achado.valor !== undefined && achado.valor !== null && String(achado.valor).trim() !== '') {
      return Array.isArray(achado.valor) ? achado.valor.join(', ') : String(achado.valor);
    }
  }
  return 'Não informado';
}

/** AAAA-MM-DD -> DD/MM/AAAA (valores que já estão em outro formato passam direto). */
export function formatarData(dataStr) {
  if (!dataStr || dataStr === 'Não informado') return '';
  const partes = dataStr.split('-');
  if (partes.length >= 3) return `${partes[2].substring(0, 2)}/${partes[1]}/${partes[0]}`;
  return dataStr;
}

/** 'sim' | 'nao' | 'na' | null (pendente) */
export function classificarResposta(valor) {
  if (valor === 'conforme' || valor === 'sim') return 'sim';
  if (valor === 'nao-conforme' || valor === 'nao') return 'nao';
  if (valor === 'nao-aplica') return 'na';
  return null;
}

/** Itens técnicos com o N° que aparece nas telas, agrupados por seção: [{ nome, itens: [{ item, numero }] }]. */
export function agruparItens({ SECOES, ITENS_POR_SECAO, numeroItem }) {
  return SECOES.map(secao => ({
    nome: categoriaDaSecao(secao),
    itens: ITENS_POR_SECAO[secao.id].filter(i => i.tipo === 'tecnico').map(item => ({ item, numero: numeroItem(item) })),
  })).filter(g => g.itens.length > 0);
}

export function extrairDadosInstituicao(vistoria) {
  const inst = vistoria.instituicao || {};
  const nome = (inst.nome || vistoria.nome || vistoria.blocoAvaliado || '').trim();
  const endereco = (inst.endereco || vistoria.endereco || '').trim();
  const cidade = (inst.cidade || vistoria.cidade || '').trim();
  const data = (inst.data || vistoria.data || '').trim();
  const avaliadores = Array.isArray(inst.avaliadores)
    ? inst.avaliadores.filter(Boolean)
    : (Array.isArray(vistoria.avaliadores) ? vistoria.avaliadores.filter(Boolean) : []);

  const obrigatorios = [
    { label: 'Instituição / Bloco Avaliado', valor: nome || 'Não informado' },
    { label: 'Endereço', valor: endereco || 'Não informado' },
    { label: 'Cidade / UF', valor: cidade || 'Não informado' },
    { label: 'Data da Vistoria', valor: data ? data.split('-').reverse().join('/') : 'Não informado' },
    { label: 'Equipe de Avaliadores', valor: avaliadores.length > 0 ? avaliadores.join(', ') : 'Não informado' },
  ];

  const opcionais = [];
  if (inst.predio || vistoria.predio) {
    opcionais.push({ label: 'Prédio', valor: (inst.predio || vistoria.predio).trim() });
  }
  if (inst.bairro || vistoria.bairro) {
    opcionais.push({ label: 'Bairro', valor: (inst.bairro || vistoria.bairro).trim() });
  }
  if (inst.rede || vistoria.rede) {
    opcionais.push({ label: 'Rede Administrativa', valor: (inst.rede || vistoria.rede).trim() });
  }
  const nivel = inst.nivelEnsino || vistoria.nivelEnsino;
  if (nivel && (Array.isArray(nivel) ? nivel.length > 0 : String(nivel).trim())) {
    const valNivel = Array.isArray(nivel) ? nivel.join(', ') : String(nivel);
    opcionais.push({ label: 'Nível de Ensino', valor: valNivel });
  }
  if (inst.numAlunos || vistoria.numAlunos) {
    opcionais.push({ label: 'Número de Alunos', valor: String(inst.numAlunos || vistoria.numAlunos) });
  }
  if (inst.numPavimentos || vistoria.numPavimentos) {
    opcionais.push({ label: 'Número de Pavimentos', valor: String(inst.numPavimentos || vistoria.numPavimentos) });
  }
  if (inst.horarioInicio || vistoria.horarioInicio) {
    opcionais.push({ label: 'Horário de Início', valor: String(inst.horarioInicio || vistoria.horarioInicio) });
  }
  if (inst.horarioTermino || vistoria.horarioTermino) {
    opcionais.push({ label: 'Horário de Término', valor: String(inst.horarioTermino || vistoria.horarioTermino) });
  }

  return { obrigatorios, opcionais, todos: [...obrigatorios, ...opcionais] };
}
