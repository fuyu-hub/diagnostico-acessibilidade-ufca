import { describe, it, expect } from 'vitest';
import dados from '../dados/checklist.json';
import * as E from '../../painel/edicao.js';
import * as H from '../../painel/historico.js';

const base = E.normalizar({ ...dados, arquivados: [], contadores: {} });
const tipos = (a, b) => H.listarMudancas(a, b).map(m => m.chave.split(':')[0] + ':' + m.tipo);
const desfazTudo = c => {
  let atual = c;
  for (let n = 0; n < 60; n += 1) {
    const lista = H.listarMudancas(base, atual);
    if (!lista.length) return atual;
    const r = lista.map(m => H.desfazer(atual, base, m)).find(x => x.conteudo);
    atual = r.conteudo;
  }
  return atual;
};

describe('histórico das edições', () => {
  it('nada mudou, nada na lista', () => {
    expect(H.listarMudancas(base, base)).toEqual([]);
  });

  it('separa criadas, alteradas, retiradas, seções, grupos e ordem', () => {
    let c = E.mudarItem(base, 2, { pergunta: 'Outra redação?', dica: 'Nova dica' });
    c = E.criarItem(c, { secaoId: 1, subgrupo: 'Calçada e Faixa Livre' }).conteudo;
    c = E.arquivarItem(c, 184);
    c = E.mudarSecao(c, 11, { nome: 'Segurança e Apoio' });
    c = E.moverGrupo(c, 11, 'Bebedouros', 1);
    const m = H.listarMudancas(base, c);
    expect(m.map(x => x.tipo)).toEqual(['alterada', 'criada', 'retirada', 'secao', 'ordem']);
    expect(m[0].campos).toEqual(['pergunta', 'dica']);
    expect(m[0].antes.pergunta).toBe(base.itens.find(i => i.id === 2).pergunta);
    expect(H.tituloDaMudanca(m[3], c)).toBe('Seção renomeada: Segurança e Apoio');
  });

  it('renomear um grupo é uma mudança só, e não uma por pergunta', () => {
    const c = E.renomearGrupo(base, 1, 'Calçada e Faixa Livre', 'Calçada');
    expect(tipos(base, c)).toEqual(['grupo:secao']);
    const juntou = E.renomearGrupo(base, 1, 'Porta Giratória', 'Porta de Acesso Principal');
    expect(H.listarMudancas(base, juntou).every(m => m.tipo === 'alterada')).toBe(true);
  });

  it('desfaz uma mudança sem tocar nas outras', () => {
    let c = E.mudarItem(base, 2, { pergunta: 'Outra redação?' });
    c = E.mudarItem(c, 3, { dica: 'Dica nova' });
    const [m] = H.listarMudancas(base, c);
    const r = H.desfazer(c, base, m).conteudo;
    expect(r.itens.find(i => i.id === 2)).toEqual(base.itens.find(i => i.id === 2));
    expect(r.itens.find(i => i.id === 3).dica).toBe('Dica nova');
  });

  it.each([
    ['texto', c => E.mudarItem(c, 2, { pergunta: 'X', imagem: null })],
    ['pergunta levada a outra seção', c => E.levarItem(c, 3, 8, 'Barras de Apoio')],
    ['pergunta arquivada', c => E.arquivarItem(c, 3)],
    ['triagem arquivada', c => E.arquivarItem(c, 1001)],
    ['pergunta criada', c => E.criarItem(c, { secaoId: 1, subgrupo: 'Porta Giratória' }).conteudo],
    ['pergunta substituída', c => E.substituirItem(c, 2, base.itens.find(i => i.id === 2)).conteudo],
    ['ordem das perguntas', c => E.moverItem(E.moverItem(c, 3, 1), 7, -1)],
    ['ordem dos grupos', c => E.moverGrupo(c, 1, 'Estacionamento', -1)],
    ['ordem das seções', c => E.moverSecao(c, 4, 1)],
    ['seção renomeada', c => E.mudarSecao(c, 2, { nome: 'Corredores', categoria: 'Outra' })],
    ['grupo renomeado e reordenado', c => E.moverItem(E.renomearGrupo(c, 1, 'Calçada e Faixa Livre', 'Calçada'), 3, 1)],
    ['pergunta arquivada em grupo renomeado', c => E.renomearGrupo(E.arquivarItem(c, 3), 1, 'Calçada e Faixa Livre', 'Calçada')],
    ['tudo junto', c => {
      let r = E.criarSecao(c, 'Nova').conteudo;
      r = E.moverSecao(E.arquivarItem(E.mudarItem(r, 9, { dica: 'x' }), 1001), 12, -1);
      return E.moverGrupo(E.levarItem(r, 88, 6, 'Refeitório/Cantina'), 3, 'Elevador', -1);
    }],
  ])('desfazer volta exatamente ao publicado: %s', (_, mudar) => {
    const c = mudar(base);
    expect(H.listarMudancas(base, c).length).toBeGreaterThan(0);
    const r = desfazTudo(c);
    expect(r.itens).toEqual(base.itens);
    expect(r.secoes).toEqual(base.secoes);
  });

  it('não desfaz a criação de uma seção que tem perguntas, e diz por quê', () => {
    let { conteudo: c, id } = E.criarSecao(base, 'Nova');
    c = E.levarItem(c, 3, id, 'Grupo');
    const m = H.listarMudancas(base, c).find(x => x.acao === 'criada');
    expect(H.desfazer(c, base, m).erro).toMatch(/tem perguntas/);
  });

  it('registra quando foi, juntando edições seguidas da mesma pergunta', () => {
    const a = E.mudarItem(base, 2, { pergunta: 'A' });
    const b = E.mudarItem(a, 2, { pergunta: 'AB', dica: 'd' });
    let log = H.registrarEdicoes([], base, a, '2026-12-26T10:00:00.000Z');
    log = H.registrarEdicoes(log, a, b, '2026-12-26T10:05:00.000Z');
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ chave: 'item:2', quando: '2026-12-26T10:05:00.000Z', campos: ['pergunta', 'dica'], titulo: 'AB' });
    log = H.registrarEdicoes(log, b, E.mudarItem(b, 2, { dica: 'e' }), '2026-12-26T12:00:00.000Z');
    expect(log).toHaveLength(2);
    expect(H.quandoFoi(log, 'item:2')).toBe('2026-12-26T12:00:00.000Z');
    expect(H.quandoFoi(log, 'item:3')).toBe('');
  });

  it('escrever a pergunta recém-criada continua sendo "criada"; restaurar aparece como restaurada', () => {
    const { conteudo: a, id } = E.criarItem(base, { secaoId: 1, subgrupo: 'Porta Giratória' });
    let log = H.registrarEdicoes([], base, a, '2026-12-26T10:00:00.000Z');
    log = H.registrarEdicoes(log, a, E.mudarItem(a, id, { pergunta: 'Nova?' }), '2026-12-26T10:01:00.000Z');
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ tipo: 'criada', titulo: 'Nova?' });
    const arq = E.arquivarItem(base, 3);
    expect(H.registrarEdicoes([], arq, E.restaurarItem(arq, 3))[0].tipo).toBe('restaurada');
  });

  it('o registro tem limite de tamanho', () => {
    let log = [];
    for (let n = 0; n < H.LIMITE_EDICOES + 20; n += 1) log = H.registrarEdicoes(log, base, E.mudarItem(base, 2, { dica: String(n) }), new Date(Date.UTC(2026, 0, 1, n)).toISOString());
    expect(log).toHaveLength(H.LIMITE_EDICOES);
  });

  it('compara textos palavra por palavra', () => {
    const r = H.compararTexto('A calçada possui faixa livre de 1,20 m?', 'A calçada tem faixa livre de 1,50 m?');
    expect(r.antes.filter(p => p.mudou).map(p => p.texto)).toEqual(['possui', '1,20']);
    expect(r.depois.filter(p => p.mudou).map(p => p.texto)).toEqual(['tem', '1,50']);
    expect(r.depois.map(p => p.texto).join('')).toBe('A calçada tem faixa livre de 1,50 m?');
    expect(H.compararTexto('', 'novo').antes).toEqual([]);
  });

  it('conta a vida de uma pergunta pelas versões e pelo rascunho', () => {
    const v11 = E.mudarItem(base, 2, { dica: 'Reescrita' });
    const rascunho = E.mudarItem(v11, 2, { pergunta: 'Outra?' });
    const passos = H.historicoDoItem(2, rascunho, v11, [{ versao: '1.1', publicadaEm: '2026-12-10', conteudo: v11 }, { versao: '1.0', publicadaEm: '', conteudo: base }], '1.1');
    expect(passos.map(p => [p.rascunho ? 'rascunho' : p.versao, p.tipo])).toEqual([['rascunho', 'alterada'], ['1.1', 'alterada'], ['1.0', 'criada']]);
  });
});
