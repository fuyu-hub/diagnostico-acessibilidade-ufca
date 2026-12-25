import { describe, it, expect, vi, beforeEach } from 'vitest';
import dados from '../dados/checklist.json';
import { problemasDoChecklist } from '../dados/validarChecklist.js';

const conteudo = (pergunta = 'Nova?') => ({
  secoes: [{ id: 1, nome: '1. Acesso' }],
  itens: [{ id: 1, tipo: 'tecnico', secaoId: 1, subgrupo: 'G', pergunta, dependeDe: null }],
});

function guardaDeMentira(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return { m, ler: async k => m.get(k), gravar: async (k, v) => { m.set(k, v); }, todas: async () => [...m] };
}

function servidor(docs) {
  const pedidos = [];
  return { pedidos, ler: async caminho => { pedidos.push(caminho); return docs[caminho] ?? null; } };
}

const publicar = (versao, extra = {}) => ({
  'checklist_publicado/atual': { versao, formato: 1, resumo: 'Mudou', ...extra },
  [`checklist_versoes/${versao}`]: { versao, formato: 1, conteudo: JSON.stringify(conteudo()) },
});

// Cada teste começa com o app recém-aberto, só com a versão 1.0
let C, V;
beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  C = await import('../dados/checklist.js');
  V = await import('../dados/versoesChecklist.js');
});

describe('Versões publicadas do checklist', () => {
  it('versão nova passa a valer só para vistorias novas e fica guardada', async () => {
    const guarda = guardaDeMentira();
    const s = servidor(publicar('1.1'));
    expect(await V.buscarVersaoPublicada({ ler: s.ler, guarda })).toMatchObject({ versao: '1.1', resumo: 'Mudou' });
    expect(C.checklistAtual().versao).toBe('1.1');
    expect(C.checklistDaVistoria({ versaoChecklist: '1.0' })).toBe(C.CHECKLIST_PADRAO);
    expect([...guarda.m.keys()]).toEqual(['versao:1.1', 'atual']);

    // Sem novidade, só lê o documento pequeno
    s.pedidos.length = 0;
    expect(await V.buscarVersaoPublicada({ ler: s.ler, guarda })).toBeNull();
    expect(s.pedidos).toEqual(['checklist_publicado/atual']);
  });

  it('reaberto sem internet, usa o que baixou', async () => {
    await V.carregarVersoesGuardadas(guardaDeMentira({ 'versao:1.1': conteudo(), atual: { versao: '1.1' } }));
    expect(C.checklistAtual().versao).toBe('1.1');
  });

  it('nada publicado, servidor fora do ar ou guarda quebrada: segue na 1.0', async () => {
    const guarda = guardaDeMentira();
    expect(await V.buscarVersaoPublicada({ ler: servidor({}).ler, guarda })).toBeNull();
    await expect(V.buscarVersaoPublicada({ ler: async () => { throw new Error('rede'); }, guarda })).rejects.toThrow('rede');
    await V.carregarVersoesGuardadas({ todas: async () => { throw new Error('banco'); } });
    expect(C.checklistAtual().versao).toBe('1.0');
  });

  it('conteúdo inválido ou de formato mais novo não é usado nem guardado', async () => {
    const guarda = guardaDeMentira();
    const docs = publicar('1.1');
    docs['checklist_versoes/1.1'].conteudo = JSON.stringify({ secoes: [], itens: [] });
    await expect(V.buscarVersaoPublicada({ ler: servidor(docs).ler, guarda })).rejects.toThrow(/inválido/);
    expect(await V.buscarVersaoPublicada({ ler: servidor(publicar('2.0', { formato: 99 })).ler, guarda })).toBeNull();
    expect(C.checklistAtual().versao).toBe('1.0');
    expect(guarda.m.size).toBe(0);
  });

  it('vistoria de versão ausente não mostra perguntas de outra, e baixar resolve', async () => {
    const v = { versaoChecklist: '1.2' };
    expect(C.temChecklist(v)).toBe(false);
    expect(C.checklistDaVistoria(v).TODOS_ITENS).toEqual([]);
    const s = servidor(publicar('1.2'));
    await Promise.all([V.garantirVersao('1.2', { ler: s.ler, guarda: guardaDeMentira() }), V.garantirVersao('1.2', { ler: s.ler })]);
    expect(s.pedidos).toHaveLength(1);
    expect(C.checklistDaVistoria(v).TODOS_ITENS).toHaveLength(1);
    expect(C.checklistAtual().versao).toBe('1.0');
  });

  it('imagem do painel é baixada com a versão, guardada e tentada de novo se falhar', async () => {
    const { escolherIlustracao } = await import('../dados/ilustracoes.js');
    const docs = publicar('1.1', { formato: 2 });
    const c = conteudo();
    c.itens[0].imagem = 'p-abc.webp';
    docs['checklist_versoes/1.1'].conteudo = JSON.stringify(c);
    const guarda = guardaDeMentira();
    await V.buscarVersaoPublicada({ ler: servidor(docs).ler, guarda });
    expect(C.checklistAtual().versao).toBe('1.1');
    expect(escolherIlustracao('p-abc.webp', true)).toBeNull();

    docs['checklist_imagens/p-abc.webp'] = { dados: 'QUJD' };
    await V.buscarVersaoPublicada({ ler: servidor(docs).ler, guarda });
    expect(escolherIlustracao('p-abc.webp', true).src).toBe('data:image/webp;base64,QUJD');
    expect(guarda.m.get('imagem:p-abc.webp')).toBe('QUJD');
    expect(escolherIlustracao('rota_acessivel.svg', true).src).toBe('/imagens/rota_acessivel.svg');
  });

  it('versão com nome estranho não vira endereço de busca', async () => {
    const s = servidor({});
    await expect(V.garantirVersao('../equipe/x', { ler: s.ler })).rejects.toThrow(/não reconhece/);
    expect(s.pedidos).toEqual([]);
  });
});

describe('Aviso de mudanças', () => {
  const h = versao => ({ versao, resumo: `Mudança ${versao}`, publicadaEm: '2026-12-24T10:00:00.000Z' });
  const atual = { versao: '1.3', resumo: 'x', historico: [h('1.3'), h('1.2'), h('1.1')] };
  const versoes = lista => lista.map(x => x.versao);

  it('mostra tudo o que mudou desde a última vista, mesmo pulando versões', () => {
    expect(versoes(V.novidadesDesde('1.1', atual))).toEqual(['1.3', '1.2']);
    expect(V.novidadesDesde('1.3', atual)).toEqual([]);
    expect(versoes(V.novidadesDesde('1.0', atual))).toEqual(['1.3', '1.2', '1.1']);
    expect(V.novidadesDesde('1.0', null)).toEqual([]);
  });

  it('a publicação só vale depois de o conteúdo estar no aparelho', async () => {
    expect(V.publicacaoAtual()).toBeNull();
    await V.carregarVersoesGuardadas(guardaDeMentira({ atual }));
    expect(V.publicacaoAtual()).toBeNull();
    await V.buscarVersaoPublicada({ ler: servidor(publicar('1.1')).ler, guarda: guardaDeMentira() });
    expect(V.publicacaoAtual().versao).toBe('1.1');
    expect(V.historicoDoChecklist()).toHaveLength(1);
  });
});

describe('Conferência do conteúdo', () => {
  it('a versão embutida passa', () => expect(problemasDoChecklist(dados)).toEqual([]));

  it('acusa cada tipo de erro', () => {
    const com = mudar => { const c = structuredClone(dados); mudar(c); return problemasDoChecklist(c).join(' '); };
    const triagem = c => c.itens.find(i => i.tipo === 'triagem');
    expect(problemasDoChecklist(null)).toHaveLength(1);
    expect(com(c => { c.itens[0].pergunta = ' '; })).toMatch(/sem texto/);
    expect(com(c => { c.itens[1].id = c.itens[0].id; })).toMatch(/repetido/);
    expect(com(c => { c.secoes.push({ id: 99, nome: 'Vazia' }); })).toMatch(/Vazia está vazia/);
    expect(com(c => { c.itens[0].secaoId = 77; })).toMatch(/seção que não existe/);
    expect(com(c => { triagem(c).dependentes.push(5555); })).toMatch(/controla uma pergunta que não existe/);
    expect(com(c => { c.itens[0].dependeDe = 5555; })).toMatch(/triagem que não existe/);
    expect(com(c => { triagem(c).dependentes.push(triagem(c).id); })).toMatch(/depende de si mesma/);
    expect(com(c => { c.itens[0].imagem = '../x.svg'; })).toMatch(/nome inválido/);
  });
});
