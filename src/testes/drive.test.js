import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { CHECKLIST_PADRAO } from '../dados/checklist.js';

const { ITENS_TECNICOS, SECOES } = CHECKLIST_PADRAO;

// Executa os arquivos do Apps Script com serviços do Google de mentira
const ler = nome => readFileSync(new URL(`../../scripts/drive/${nome}`, import.meta.url), 'utf8');

const documento = (id, enviadaEm, endereco) => ({
  document: {
    name: `projects/p/databases/(default)/documents/coleta/${id}`,
    fields: {
      enviadaEm: { timestampValue: enviadaEm },
      versaoTermo: { stringValue: '3.0' },
      ficha: { mapValue: { fields: {
        endereco: { stringValue: endereco }, data: { stringValue: '2026-12-23' },
        nivelEnsino: { arrayValue: { values: [{ stringValue: 'Ensino Médio' }] } },
      } } },
      respostas: { mapValue: { fields: { 1: { stringValue: 'conforme' }, 2: { stringValue: 'nao_conforme' } } } },
      resultado: { mapValue: { fields: { nota: { integerValue: '5' }, faixa: { stringValue: 'INSUFICIENTE' } } } },
    },
  },
});

function ambiente(coleta) {
  const props = new Map();
  const arquivos = [];
  const lixeira = [];
  const resposta = dados => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(dados) });
  const criar = (nome, conteudo) => {
    arquivos.push({ nome, conteudo });
    const id = `f${arquivos.length}`;
    return { getId: () => id };
  };
  const contexto = vm.createContext({
    console: { log() {}, warn() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
    ScriptApp: { getOAuthToken: () => 't' },
    Utilities: { newBlob: html => ({ getAs: () => ({ setName: nome => ({ nome, html }) }) }) },
    DriveApp: {
      getFolderById: () => ({ createFile: (a, b) => (typeof a === 'string' ? criar(a, b) : criar(a.nome, a.html)) }),
      getFileById: id => ({ setTrashed: () => lixeira.push(id) }),
    },
    UrlFetchApp: {
      fetch: (_url, opcoes) => {
        const q = JSON.parse(opcoes.payload).structuredQuery;
        const depois = q.where?.fieldFilter.value.timestampValue ?? '';
        return resposta(coleta.filter(d => d.document.fields.enviadaEm.timestampValue > depois));
      },
    },
  });
  vm.runInContext(`${ler('Checklist.gs')}\n${ler('Codigo.gs')}\nthis.CHECKLIST = CHECKLIST;`, contexto);
  return { contexto, arquivos, lixeira };
}

describe('Cópia para o Drive', () => {
  it('cria JSON e PDF com o endereço, uma vez por envio', () => {
    const { contexto, arquivos } = ambiente([documento('abcdefgh-1', '2026-12-23T10:00:00Z', 'Rua <b>A</b>')]);
    contexto.copiarParaDrive();
    contexto.copiarParaDrive();
    expect(arquivos.map(a => a.nome.split('.').pop())).toEqual(['json', 'pdf']);
    expect(JSON.parse(arquivos[0].conteudo)).toMatchObject({
      id: 'abcdefgh-1', respostas: { 1: 'conforme' }, ficha: { nivelEnsino: ['Ensino Médio'] },
    });
    expect(arquivos[1].conteudo).toContain('Rua &lt;b&gt;A&lt;/b&gt;');
    expect(arquivos[1].conteudo).toContain('IAA geral: 5,0');
  });

  it('vistoria editada substitui os arquivos anteriores', () => {
    const coleta = [documento('v1', '2026-12-23T10:00:00Z', 'A')];
    const { contexto, arquivos, lixeira } = ambiente(coleta);
    contexto.copiarParaDrive();
    coleta[0] = documento('v1', '2026-12-23T11:00:00Z', 'A');
    contexto.copiarParaDrive();
    expect(arquivos).toHaveLength(4);
    expect(lixeira).toEqual(['f1', 'f2']);
  });

  it('usa as mesmas seções e itens do app', () => {
    const { contexto } = ambiente([]);
    expect(contexto.CHECKLIST.map(s => s.nome)).toEqual(SECOES.map(s => s.nome));
    expect(contexto.CHECKLIST.flatMap(s => s.itens.map(([id]) => id))).toEqual(ITENS_TECNICOS.map(i => i.id));
  });
});
