import { describe, it, expect } from 'vitest';
import {
  analisar, analiseParaCsv, chaveLocal, comparar, maisRecentes, opcoesDe, parecidos, recortar,
} from '../../painel/calculos.js';

const v = (id, ficha, respostas = {}, enviadaEm = '2026-12-20T15:00:00.000Z') => ({ id, ficha, respostas, enviadaEm });
const sim = 'conforme', nao = 'nao_conforme', na = 'nao_aplica';

describe('Análise geral do painel', () => {
  it('reconhece o mesmo local escrito com abreviação e sem acento', () => {
    const a = v('a', { endereco: 'Av. São José, nº 100', cidade: 'Crato, CE' });
    const b = v('b', { endereco: 'avenida sao jose 100', cidade: 'Crato' });
    expect(chaveLocal(a)).toBe(chaveLocal(b));
  });

  it('não junta blocos de ano diferente, nem endereços sem número ou ausentes', () => {
    const bloco = ano => v(ano, { endereco: 'Rua A, 1', cidade: 'Crato', anoConstrucao: ano });
    expect(maisRecentes([bloco('1990'), bloco('2020')])).toHaveLength(2);
    const semNumero = id => v(id, { endereco: 'Zona rural, s/n', cidade: 'Crato' });
    expect(maisRecentes([semNumero('a'), semNumero('b')])).toHaveLength(2);
    expect(maisRecentes([v('a', { cidade: 'Crato' }), v('b', { cidade: 'Crato' })])).toHaveLength(2);
  });

  it('o bloco ou prédio separa vistorias do mesmo endereço e reúne revistorias', () => {
    const b = (id, predio, data) => v(id, { endereco: 'Rua A, 1', cidade: 'Crato', predio, data });
    const lista = [b('a1', 'Bloco A', '2026-12-01'), b('a2', 'bl. a', '2026-12-10'), b('m', 'Bloco M', '2026-12-02')];
    expect(maisRecentes(lista).map(r => r.id)).toEqual(['a2', 'm']);
    expect(parecidos(maisRecentes(lista))).toEqual([]);
    expect(parecidos([lista[0], b('sem', '', '2026-12-03')])).toHaveLength(1);
  });

  it('de cada local, fica a vistoria de data mais recente, não a que chegou por último', () => {
    const nova = v('nova', { endereco: 'Rua A, 1', data: '2026-12-10' }, {}, '2026-12-11T10:00:00Z');
    const antiga = v('antiga', { endereco: 'R. A, 1', data: '2026-11-01' }, {}, '2026-12-20T10:00:00Z');
    expect(maisRecentes([antiga, nova]).map(r => r.id)).toEqual(['nova']);
  });

  it('médias, faixas e itens conferem com a conta feita à mão', () => {
    // Itens 1 a 4 são da seção 1. Notas: 1/2 = 5,0 e 3/3 = 10,0; a média é 7,5 (e não 4/5 = 8,0)
    const a = analisar([v('a', {}, { 1: sim, 2: nao, 3: na }), v('b', {}, { 1: sim, 2: sim, 4: sim, 3: na }), v('c', {}, {})]);
    expect(a.media).toBe(7.5);
    expect(a.faixas.map(f => f.n)).toEqual([0, 1, 0, 1]);
    expect(a.secoes[0]).toMatchObject({ id: 1, media: 7.5, n: 2 });
    expect(a.secoes[1]).toMatchObject({ media: null, n: 0 });
    expect(a.itens).toEqual([expect.objectContaining({ id: 2, nao: 1, aplicaveis: 2, pct: 50 })]);
  });

  it('filtra por cidade, rede, nível e período', () => {
    const lista = [
      v('a', { cidade: 'Crato, CE', rede: 'Municipal', nivelEnsino: ['Médio', 'Fundamental'], data: '2026-12-01' }),
      v('b', { cidade: 'crato', rede: 'Estadual', nivelEnsino: 'Médio', data: '2026-12-05' }),
      v('c', {}),
    ];
    expect(opcoesDe(lista, 'cidade').map(o => o.rotulo)).toEqual(['Crato, CE', 'Não informado']);
    const ids = f => recortar(lista, f).map(r => r.id);
    expect(ids({ cidade: 'crato' })).toEqual(['a', 'b']);
    expect(ids({ cidade: '' })).toEqual(['c']);
    expect(ids({ nivel: 'medio', rede: 'municipal' })).toEqual(['a']);
    expect(ids({ de: '2026-12-02', ate: '2026-12-05' })).toEqual(['b']);
  });

  it('compara grupos do pior para o melhor', () => {
    const lista = [v('a', { rede: 'Municipal' }, { 1: sim }), v('b', { rede: 'Estadual' }, { 1: nao })];
    expect(comparar(lista, 'rede').map(g => [g.rotulo, g.media, g.n])).toEqual([['Estadual', 0, 1], ['Municipal', 10, 1]]);
  });

  it('aponta endereços parecidos para conferência', () => {
    const lista = [
      v('a', { endereco: 'Av. Principal, 2500', cidade: 'Crato' }), v('b', { endereco: 'Principal, 2500', cidade: 'Crato, CE' }),
      v('c', { endereco: 'Rua Nova, 15', cidade: 'Crato' }),
    ];
    expect(parecidos(lista).map(p => p.map(r => r.id))).toEqual([['a', 'b']]);
  });

  it('dados malformados não quebram a análise nem o CSV', () => {
    const lista = [{ id: 'x' }, v('y', { cidade: { a: 1 }, nivelEnsino: 3, data: 'ontem' }, 'texto', ''), v('z', { cidade: '=1+1' }, { 1: { a: 1 } })];
    expect(() => analiseParaCsv(maisRecentes(lista))).not.toThrow();
    expect(analiseParaCsv(lista)).toContain(";'=1+1;");
  });
});
