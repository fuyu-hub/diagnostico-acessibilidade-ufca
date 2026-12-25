import { describe, it, expect } from 'vitest';
import { CHECKLIST_PADRAO } from '../dados/checklist.js';
import { criarEnvelopeExportacao } from '../dados/exportacao.js';
import { coletaParaCsv } from '../dados/coletaCsv.js';
import { recortar } from '../../painel/calculos.js';
import { CODIGO_ATUAL, conferir, lerArquivo } from '../../painel/importacao.js';

const ID = '3f2b8c1e-5d47-4a9b-8c21-9e0f1a2b3c4d';
const tecnicos = CHECKLIST_PADRAO.ITENS_TECNICOS;

const atual = (extra = {}) => ({
  vistoriaId: ID, versaoChecklist: '1.0', status: 'concluida',
  dataCriacao: '2026-10-05T12:00:00.000Z', dataUltimaEdicao: '2026-10-05T15:00:00.000Z',
  blocoAvaliado: 'Escola Segredo',
  instituicao: { nome: 'Escola Segredo', avaliadores: ['Fulana Teste'], endereco: 'Rua A, 10', cidade: 'Crato, CE', data: '2026-10-05', nivelEnsino: ['Médio'] },
  dadosVistoria: Object.fromEntries(tecnicos.map((i, k) => [i.id, { resposta: k ? 'conforme' : 'nao_conforme', observacao: 'obs secreta', fotos: ['data:image/jpeg;base64,foto'] }])),
  ...extra,
});
const antiga = (respostas, extra = {}) => ({
  id: '1757800000000', nome: 'Escola Velha', endereco: 'Rua B, 20', cidade: 'Barbalha', data: '14/09/2026', avaliadores: ['Beltrano'],
  criadaEm: '2026-09-14T12:00:00.000Z', respostas, ...extra,
});
const ler = async dado => lerArquivo('a.json', JSON.stringify(dado));
const uma = async dado => (await ler(dado)).lidas[0];

describe('Importação de vistorias antigas', () => {
  it('lê o arquivo do app sem o termo e não leva nomes, fotos nem observações', async () => {
    const l = await uma(criarEnvelopeExportacao(atual()));
    expect(l).toMatchObject({ id: ID, impede: '', escolhida: true, respondidas: 179, avisos: [] });
    expect(l.copia).toMatchObject({ versaoTermo: 'nenhum', ficha: { endereco: 'Rua A, 10', data: '2026-10-05' }, resultado: { naoConformes: 1, conformes: 178 } });
    expect(JSON.stringify(l.copia)).not.toMatch(/Segredo|Fulana|secreta|base64/);
    expect(l.copia).not.toHaveProperty('versaoApp');
  });

  it('a numeração antiga cobre itens que existem, sem repetir destino', () => {
    const destinos = Object.values(CODIGO_ATUAL);
    expect(destinos).toHaveLength(178);
    expect(new Set(destinos).size).toBe(178);
    expect(destinos.every(d => tecnicos.some(i => String(i.id) === d))).toBe(true);
    // Largura da escada externa, corrimãos, vagas e último item
    expect(CODIGO_ATUAL).toMatchObject({ 15: '13', 32: '28', 53: '46', 104: '184', 208: '182' });
    expect(CODIGO_ATUAL[79]).toBeUndefined();
  });

  it('formato antigo: traduz as perguntas, a data e o código é sempre o mesmo', async () => {
    const arquivo = antiga({ 15: { valor: 'nao-conforme' }, 79: { valor: 'conforme' }, 208: { valor: 'conforme' } });
    const [a, b] = [await uma([arquivo]), await uma(arquivo)];
    expect(a.id).toBe(b.id);
    expect(a.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a.copia.respostas).toEqual({ 13: 'nao_conforme', 182: 'conforme' });
    expect(a.copia.ficha.data).toBe('2026-09-14');
    expect(a.escolhida).toBe(false); // incompleta: quem importa decide
  });

  it('formato novo com a numeração antiga também é traduzido; na dúvida, não entra', async () => {
    const r = (...codigos) => Object.fromEntries(codigos.map(c => [c, { resposta: 'conforme' }]));
    const de17 = { dataCriacao: '2026-09-17T12:00:00.000Z' };
    expect((await uma(atual({ ...de17, dadosVistoria: r(15, 208) }))).copia.respostas).toEqual({ 13: 'conforme', 182: 'conforme' });
    expect((await uma(atual({ ...de17, dadosVistoria: r(15) }))).impede).toMatch(/renumeradas/);
    expect((await uma(atual({ ...de17, dadosVistoria: r(15, 1001, 208) }))).impede).toMatch(/renumeradas/);
    const convertida = atual({ dadosVistoria: r(15, 1001) });
    expect((await uma({ ...convertida, instituicao: { ...convertida.instituicao, idLegado: '1757800000000' } })).impede).toMatch(/renumeradas/);
    expect((await uma(atual({ dadosVistoria: r(15, 1001) }))).impede).toBe('');
  });

  it('recusa o que não é vistoria, sem perder as outras do arquivo', async () => {
    const r = await ler([atual(), { foo: 1 }, null]);
    expect(r.lidas).toHaveLength(1);
    expect(r.erros).toHaveLength(2);
    expect((await lerArquivo('b.json', '{')).erros[0]).toMatch(/não é um JSON válido/);
    expect((await ler({ id: 'x', ficha: {}, respostas: {} })).erros[0]).toMatch(/cópia da coleta/);
    expect((await uma(atual({ versaoChecklist: '9.9' }))).impede).toMatch(/versão do checklist/);
    expect((await uma(atual({ dadosVistoria: {} }))).impede).toMatch(/nenhuma resposta/);
  });

  it('feita com o termo segue o que o termo prometeu e não vem marcada', async () => {
    const l = await uma(atual({ consentimento: { aceito: true, versaoTermo: '2.0', dataAceite: '2026-11-12T10:00:00.000Z' } }));
    expect(l.escolhida).toBe(false);
    expect(l.copia.versaoTermo).toBe('2.0');
    expect(l.copia.ficha).not.toHaveProperty('endereco');
  });

  it('não repete: mesma vistoria em dois arquivos, já no painel ou mesmo local e dia', async () => {
    const velha = await uma(atual());
    const nova = await uma(atual({ dataUltimaEdicao: '2026-10-06T15:00:00.000Z' }));
    expect(conferir([nova, velha], [])).toEqual([nova]);
    expect(conferir([nova], [{ ...nova.copia, id: ID }])[0]).toMatchObject({ impede: 'Já está no painel.', escolhida: false });
    const outra = conferir([nova], [{ ...nova.copia, id: 'outra' }])[0];
    expect(outra).toMatchObject({ impede: '', escolhida: false });
    expect(outra.avisos[0]).toMatch(/mesmo dia/);
  });

  it('a análise separa importadas e a planilha traz a origem', () => {
    const registros = [{ id: 'a', respostas: {} }, { id: 'b', origem: 'importada', respostas: {} }];
    const ids = origem => recortar(registros, { origem }).map(r => r.id);
    expect([ids(null), ids('app'), ids('importada')]).toEqual([['a', 'b'], ['a'], ['b']]);
    expect(coletaParaCsv(registros)).toMatch(/;app;[\s\S]*;importada;/);
  });
});
