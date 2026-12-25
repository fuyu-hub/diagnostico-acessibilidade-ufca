import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { CHECKLIST_PADRAO } from '../dados/checklist.js';

const { ITENS_TECNICOS, SECOES } = CHECKLIST_PADRAO;

// Executa os arquivos do Apps Script com serviços do Google de mentira
const ler = nome => readFileSync(new URL(`../../scripts/drive/${nome}`, import.meta.url), 'utf8');

const documento = (id, enviadaEm, endereco, versaoChecklist = '1.0') => ({
  document: {
    name: `projects/p/databases/(default)/documents/coleta/${id}`,
    fields: {
      enviadaEm: { timestampValue: enviadaEm },
      versaoTermo: { stringValue: '3.0' },
      versaoChecklist: { stringValue: versaoChecklist },
      ficha: { mapValue: { fields: {
        endereco: { stringValue: endereco }, data: { stringValue: '2026-12-23' },
        nivelEnsino: { arrayValue: { values: [{ stringValue: 'Ensino Médio' }] } },
      } } },
      respostas: { mapValue: { fields: { 1: { stringValue: 'conforme' }, 2: { stringValue: 'nao_conforme' } } } },
      resultado: { mapValue: { fields: { nota: { integerValue: '5' }, faixa: { stringValue: 'INSUFICIENTE' } } } },
    },
  },
});

function ambiente(coleta, versoes = {}) {
  const props = new Map();
  const arquivos = [];
  const lixeira = [];
  const resposta = (dados, codigo = 200) => ({ getResponseCode: () => codigo, getContentText: () => JSON.stringify(dados) });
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
      fetch: (url, opcoes) => {
        const versao = url.match(/checklist_versoes\/(.+)$/)?.[1];
        if (versao) {
          return versoes[versao]
            ? resposta({ name: `x/${versao}`, fields: { conteudo: { stringValue: JSON.stringify(versoes[versao]) } } })
            : resposta({}, 404);
        }
        const id = url.match(/documents\/coleta\/(.+)$/)?.[1];
        if (id) {
          const achado = coleta.find(d => d.document.name.endsWith(`/${id}`));
          return achado ? resposta(achado.document) : resposta({}, 404);
        }
        const q = JSON.parse(opcoes.payload).structuredQuery;
        const depois = q.where?.fieldFilter.value.timestampValue ?? '';
        return resposta(coleta.filter(d => d.document.fields.enviadaEm.timestampValue > depois));
      },
    },
  });
  vm.runInContext(`${ler('Codigo.gs')}\n${ler('Checklist.gs')}\nthis.CHECKLIST = CHECKLIST;`, contexto);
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

  it('usa as perguntas da versão da vistoria, no PDF e no JSON', () => {
    const versoes = { 1.1: {
      secoes: [{ id: 5, nome: '1. Nova seção' }, { id: 1, nome: '2. Acesso' }],
      itens: [{ id: 1, secaoId: 1, tipo: 'tecnico', pergunta: 'Texto mudado?' }, { id: 7, secaoId: 5, tipo: 'triagem', pergunta: 'Existe?' }, { id: 900, secaoId: 5, tipo: 'tecnico', pergunta: 'Pergunta nova?' }],
    } };
    const { contexto, arquivos } = ambiente([
      documento('nova', '2026-12-23T10:00:00Z', 'A', '1.1'), documento('antiga', '2026-12-23T11:00:00Z', 'B'),
    ], versoes);
    contexto.copiarParaDrive();
    expect(JSON.parse(arquivos[0].conteudo).itens).toEqual([
      { numero: 1, id: 900, categoria: '1. Nova seção', pergunta: 'Pergunta nova?', resposta: 'Sem resposta' },
      { numero: 2, id: 1, categoria: '2. Acesso', pergunta: 'Texto mudado?', resposta: 'Sim' },
    ]);
    expect(arquivos[1].conteudo).toContain('Pergunta nova?');
    expect(arquivos[1].conteudo).toContain('Checklist versão 1.1');
    expect(JSON.parse(arquivos[2].conteudo).itens).toHaveLength(ITENS_TECNICOS.length);
    expect(arquivos[3].conteudo).not.toContain('Pergunta nova?');
  });

  it('uma vistoria com problema não segura as outras, e é tentada de novo', () => {
    const coleta = [documento('ruim', '2026-12-23T10:00:00Z', 'A', '1.7'), documento('boa', '2026-12-23T11:00:00Z', 'B')];
    const versoes = {};
    const { contexto, arquivos } = ambiente(coleta, versoes);
    expect(() => contexto.copiarParaDrive()).toThrow(/ruim \(checklist versão 1.7 não encontrado\)/);
    expect(arquivos).toHaveLength(2);
    expect(() => contexto.copiarParaDrive()).toThrow(/ruim/);
    expect(arquivos).toHaveLength(2);

    versoes['1.7'] = { secoes: [{ id: 1, nome: '1. X' }], itens: [{ id: 1, secaoId: 1, tipo: 'tecnico', pergunta: 'Ok?' }] };
    contexto.copiarParaDrive();
    contexto.copiarParaDrive();
    expect(arquivos).toHaveLength(4);
  });

  it('vistoria inválida excluída da coleta deixa de ser tentada', () => {
    const coleta = [documento('ruim', '2026-12-23T10:00:00Z', 'A', '../equipe')];
    const { contexto } = ambiente(coleta);
    expect(() => contexto.copiarParaDrive()).toThrow(/não encontrado/);
    coleta.length = 0;
    expect(() => contexto.copiarParaDrive()).not.toThrow();
  });

  it('usa as mesmas seções e itens do app', () => {
    const { contexto } = ambiente([]);
    expect(contexto.CHECKLIST.map(s => s.nome)).toEqual(SECOES.map(s => s.nome));
    expect(contexto.CHECKLIST.flatMap(s => s.itens.map(([id]) => id))).toEqual(ITENS_TECNICOS.map(i => i.id));
  });
});
