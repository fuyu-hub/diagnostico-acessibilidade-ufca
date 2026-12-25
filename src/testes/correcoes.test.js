import { describe, it, expect, beforeEach, vi } from 'vitest';
import { entrarNoGrupo, sairDoGrupo, iniciarSincronizacao, contarRetidas, contarPorPessoa, fotosFaltando } from '../dados/sincronizacao.js';
import { obterAutorLocal } from '../dados/identidade.js';
import { anotarNaDivergencia, mesclarItem, opcoesDoItem, temDivergencia } from '../dados/mescla.js';
import { enviarPendentes, estadoEnvio, precisaEnviar } from '../dados/coleta.js';
import { VERSAO_TERMO } from '../dados/consentimento.js';
import { dataLocal } from '../utilitarios/data.js';
import { CHECKLIST_PADRAO } from '../dados/checklist.js';

const { rotuloItem, ITENS_TECNICOS, TODOS_ITENS } = CHECKLIST_PADRAO;

// Falhas achadas na auditoria de 23/12/2026 (planejamento/auditoria_ui_2026-12-23)
beforeEach(() => {
  const dados = new Map();
  globalThis.localStorage = {
    getItem: k => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => dados.set(k, String(v)),
    removeItem: k => dados.delete(k),
  };
});

const resposta = (autor, atualizadaEm, extra = {}) => ({ resposta: 'conforme', observacao: '', autor, atualizadaEm, ...extra });
const recusa = () => Object.assign(new Error('recusado'), { code: 'permission-denied' });

/** Firestore de mentira, com um grupo e as cópias dos participantes em `docs`. */
function nuvem({ grupo, docs = {}, uid = 'eu' }) {
  const ouvintes = [];
  const fs = {
    doc: (_db, ...partes) => partes.join('/'),
    collection: (_db, ...partes) => partes.join('/'),
    serverTimestamp: () => 'agora',
    getDoc: async () => ({ exists: () => true, data: () => grupo }),
    getDocFromServer: async () => {
      if (!docs[uid]) throw recusa();
      return { exists: () => true, data: () => docs[uid] };
    },
    getDocs: async () => ({ docs: Object.entries(docs).map(([id, d]) => ({ id, data: () => d })) }),
    setDoc: vi.fn(async (caminho, dados) => {
      if (grupo.status === 'concluida') throw recusa();
      docs[caminho.split('/').pop()] = { ...docs[uid], ...dados };
    }),
    deleteField: () => undefined,
    updateDoc: vi.fn(async (caminho, dados) => { Object.assign(docs[uid], dados); }),
    onSnapshot: (ref, a, b) => { ouvintes.push({ ref, fn: typeof a === 'function' ? a : b }); return () => {}; },
  };
  const avisar = () => ouvintes.forEach(({ ref, fn }) => (ref.endsWith('participantes')
    ? fn({ metadata: {}, docs: Object.entries(docs).map(([id, d]) => ({ id, data: () => d })) })
    : fn({ exists: () => true, data: () => grupo })));
  return { conectar: async () => ({ db: {}, fs, uid }), fs, docs, avisar };
}

describe('Correções da auditoria', () => {
  it('voltar ao grupo não apaga as respostas que já estavam no servidor', async () => {
    const grupo = { status: 'aberta', vistoriaId: 'v1', criadoPor: 'outra' };
    const n = nuvem({ grupo, docs: { eu: { nome: 'João', respostas: { 1: resposta('a', '2026-01-01') } } } });
    const { copias } = await entrarNoGrupo('c', 'João', n.conectar);
    expect(Object.keys(n.docs.eu.respostas)).toEqual(['1']);
    expect(copias[0][1].resposta).toBe('conforme');
  });

  it('a primeira entrada, sem cópia anterior, funciona', async () => {
    const n = nuvem({ grupo: { status: 'aberta', vistoriaId: 'v1', criadoPor: 'outra' } });
    await entrarNoGrupo('c', 'João', n.conectar);
    expect(n.docs.eu.nome).toBe('João');
  });

  it('sair envia o que faltava, marca a cópia e não apaga as respostas', async () => {
    const n = nuvem({ grupo: { status: 'aberta' }, docs: { eu: { nome: 'João', respostas: {} } } });
    const v = { grupo: { codigo: 'c', nome: 'João' }, dadosVistoria: { 1: resposta('eu', 't1') } };
    await sairDoGrupo(v, n.conectar);
    expect(n.docs.eu).toMatchObject({ saiuEm: 'agora', respostas: { 1: { resposta: 'conforme' } } });
  });

  it('dá para sair com o grupo fechado, mesmo sem este aparelho saber que fechou', async () => {
    const n = nuvem({ grupo: { status: 'concluida' }, docs: { eu: { nome: 'João', respostas: {} } } });
    await sairDoGrupo({ grupo: { codigo: 'c', nome: 'João' }, dadosVistoria: { 1: resposta('eu', 't1') } }, n.conectar);
    expect(n.docs.eu).toMatchObject({ saiuEm: 'agora', respostas: {} });
  });

  it('conta quantas respostas são de cada pessoa, sem perder as de quem saiu', () => {
    const dados = { 1: resposta('eu', 't1'), 2: resposta('ana', 't1'), 3: resposta('ana', 't2'), 4: resposta('saiu', 't1'), 5: { observacao: 'x' }, 99: resposta('eu', 't1') };
    const itens = [1, 2, 3, 4, 5].map(id => ({ id }));
    expect(contarPorPessoa(dados, itens, [{ autor: 'eu' }, { autor: 'ana' }, { autor: 'bia' }]))
      .toEqual({ total: 4, porAutor: { eu: 1, ana: 2, bia: 0 }, outras: 1 });
  });

  it('não espera fotos de quem saiu', () => {
    expect(fotosFaltando({}, [{ nome: 'João', fotos: { 1: 2 }, saiu: true }])).toEqual([]);
  });

  it('conta só as respostas deste aparelho que não chegaram ao servidor', () => {
    const locais = { 1: resposta('eu', 't1'), 2: resposta('eu', 't2'), 3: resposta('outro', 't3') };
    expect(contarRetidas(locais, [{ 1: resposta('eu', 't1') }], 'eu')).toBe(1);
  });

  it('grupo apagado do servidor é avisado, e nada mais é enviado', async () => {
    const n = nuvem({ grupo: { status: 'aberta' }, docs: { eu: { nome: 'João', respostas: {} } } });
    const ouvintes = {};
    n.fs.onSnapshot = (ref, a, b) => { ouvintes[ref.endsWith('participantes') ? 'p' : 'g'] = typeof a === 'function' ? a : b; return () => {}; };
    let estado;
    const fechamentos = [];
    const sessao = iniciarSincronizacao({
      codigo: 'c', conectar: n.conectar, aplicarRemoto: () => {}, aoMudarEstado: e => { estado = e; }, aoMudarFechamento: f => fechamentos.push(f),
      obterLocal: () => ({ grupo: { nome: 'João' }, dataUltimaEdicao: 'e1', dadosVistoria: {} }),
    });
    await vi.waitFor(() => expect(ouvintes.g).toBeDefined());
    ouvintes.g({ exists: () => false, metadata: { fromCache: true } });
    expect(fechamentos).toEqual([]);
    ouvintes.g({ exists: () => false, metadata: { fromCache: false } });
    expect(estado).toMatchObject({ apagado: true, status: 'concluida' });
    expect(fechamentos).toEqual([true]);
    sessao.avisarMudanca();
    sessao.descarregar();
    expect(n.fs.setDoc).not.toHaveBeenCalled();
  });

  it('com o grupo fechado, avisa o que ficou retido e envia ao reabrir', async () => {
    const eu = obterAutorLocal();
    const grupo = { status: 'concluida', criadoPor: 'outra' };
    const n = nuvem({ grupo, docs: { eu: { nome: 'João', respostas: {} } } });
    const local = { grupo: { nome: 'João' }, dataUltimaEdicao: 'e1', dadosVistoria: { 1: resposta(eu, 't1') } };
    let estado;
    iniciarSincronizacao({
      codigo: 'c', conectar: n.conectar, obterLocal: () => local, aplicarRemoto: () => {}, aoMudarEstado: e => { estado = e; },
    });
    await vi.waitFor(() => { n.avisar(); expect(estado?.status).toBe('concluida'); });
    expect(estado.retidas).toBe(1);
    expect(n.fs.setDoc).not.toHaveBeenCalled();

    grupo.status = 'aberta';
    n.avisar();
    await vi.waitFor(() => expect(n.docs.eu.respostas[1]).toBeDefined());
    n.avisar();
    expect(estado.retidas).toBe(0);
  });

  it('envio recusado não aparece como enviado e é tentado de novo mais tarde', async () => {
    const v = {
      vistoriaId: 'v1', status: 'concluida', dataUltimaEdicao: 'e1', dadosVistoria: {},
      consentimento: { aceito: true, versaoTermo: VERSAO_TERMO, dataAceite: 'x' },
    };
    const fs = { doc: () => 'x', serverTimestamp: () => 0, setDoc: async () => { throw recusa(); } };
    await enviarPendentes([v], async () => ({ db: {}, uid: 'eu', fs }));
    expect(estadoEnvio(v).estado).toBe('recusada');
    expect(precisaEnviar(v)).toBe(false);
    vi.useFakeTimers({ now: Date.now() + 2 * 3600e3 });
    expect(precisaEnviar(v)).toBe(true);
    vi.useRealTimers();
  });

  it('a data é a do aparelho, mesmo à noite', () => {
    expect(dataLocal(new Date(2026, 11, 23, 23, 30))).toBe('2026-12-23');
  });

  it('mudar a observação durante uma divergência não a decide', () => {
    const eu = resposta('eu', '2026-01-01T10:00:00.000Z', { resposta: 'nao_conforme' });
    const ana = resposta('ana', '2026-01-01T11:00:00.000Z');
    // Na tela aparece a da Ana, a mais recente
    const depois = anotarNaDivergencia(mesclarItem([eu, ana]), { resposta: 'conforme', observacao: 'degrau' }, 'eu');
    expect(temDivergencia(depois)).toBe(true);
    const minhas = opcoesDoItem(depois).filter(o => o.autor === 'eu');
    expect(minhas).toHaveLength(1);
    expect(minhas[0]).toMatchObject({ resposta: 'nao_conforme', observacao: 'degrau' });
    // No aparelho da Ana, que ainda tem as duas antigas, o resultado é o mesmo
    expect(temDivergencia(mesclarItem([mesclarItem([eu, ana]), depois]))).toBe(true);
  });

  it('usa o número oficial do item, e triagem não tem número', () => {
    expect(rotuloItem(ITENS_TECNICOS[70])).toBe('Item 71');
    expect(rotuloItem(TODOS_ITENS.find(i => i.tipo === 'triagem'))).toMatch(/^Triagem/);
  });
});
