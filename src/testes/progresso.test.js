import { beforeEach, describe, expect, it } from 'vitest';
import { sincronizarProgresso, montarProgresso } from '../dados/progresso.js';

let servidor;
let falha;
const MIN = 60 * 1000;
const conectar = async () => ({
  db: {}, uid: 'eu',
  fs: {
    doc: (_db, colecao, id) => `${colecao}/${id}`,
    serverTimestamp: () => 'agora',
    setDoc: async (caminho, dados) => {
      if (falha) throw Object.assign(new Error(falha), { code: falha });
      servidor.set(caminho, dados);
    },
    deleteDoc: async caminho => { servidor.delete(caminho); },
  },
});

beforeEach(() => {
  const dados = new Map();
  globalThis.localStorage = { getItem: k => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, String(v)), removeItem: k => dados.delete(k) };
  servidor = new Map();
  falha = null;
});

const vistoria = (extra = {}) => ({
  vistoriaId: 'v1', status: 'em_andamento', versaoChecklist: '1.0',
  dataCriacao: '2026-12-28T10:00:00.000Z', dataUltimaEdicao: '2026-12-28T11:00:00.000Z',
  consentimento: { aceito: true, versaoTermo: '3.2', dataAceite: '2026-12-28T09:00:00.000Z' },
  instituicao: { nome: 'Escola Modelo', endereco: 'Rua A, 10', cidade: 'Crato', avaliadores: ['Ana'] },
  dadosVistoria: { 1: { resposta: 'conforme', observacao: 'Maria' } },
  ...extra,
});
const enviar = (lista, agora = 0) => sincronizarProgresso(lista, conectar, agora);

describe('Andamento das vistorias', () => {
  it('leva o local e a contagem, sem respostas nem nomes', () => {
    const p = montarProgresso(vistoria());
    expect(p).toMatchObject({ ficha: { endereco: 'Rua A, 10', cidade: 'Crato' }, respondidos: 1, total: 179 });
    expect(JSON.stringify(p)).not.toMatch(/Escola Modelo|Ana|Maria|conforme/);
  });

  it('não envia com termo anterior, nem pelo aparelho de quem só participa do grupo', async () => {
    await enviar([
      vistoria({ consentimento: { aceito: true, versaoTermo: '3.1', dataAceite: 'x' } }),
      vistoria({ vistoriaId: 'v2', grupo: { papel: 'participante' } }),
      vistoria({ vistoriaId: 'v3', status: 'concluida' }),
    ]);
    expect(servidor.size).toBe(0);
  });

  it('espera 2 minutos entre envios da mesma vistoria', async () => {
    await enviar([vistoria()]);
    const editada = vistoria({ dataUltimaEdicao: '2026-12-28T11:01:00.000Z' });
    await enviar([editada], MIN);
    expect(servidor.get('progresso/v1').editadaEm).toBe('2026-12-28T11:00:00.000Z');
    await enviar([editada], 2 * MIN);
    expect(servidor.get('progresso/v1').editadaEm).toBe('2026-12-28T11:01:00.000Z');
  });

  it('some ao ser excluída do aparelho', async () => {
    await enviar([vistoria()]);
    await enviar([]);
    expect(servidor.size).toBe(0);
  });

  it('concluída, só some depois que a coleta confirma o recebimento', async () => {
    await enviar([vistoria()]);
    const pronta = vistoria({ status: 'concluida' });
    await enviar([pronta]);
    expect(servidor.size).toBe(1);
    localStorage.setItem('ufca:coleta:enviadas:v1', JSON.stringify({ v1: { edicao: 'x', enviadaEm: 'x' } }));
    await enviar([pronta]);
    expect(servidor.size).toBe(0);
  });

  it('recusada, espera uma hora; sem internet, tenta logo', async () => {
    falha = 'unavailable';
    await enviar([vistoria()]);
    falha = 'permission-denied';
    await enviar([vistoria()]);
    falha = null;
    await enviar([vistoria()], 30 * MIN);
    expect(servidor.size).toBe(0);
    await enviar([vistoria()], 61 * MIN);
    expect(servidor.size).toBe(1);
  });
});
