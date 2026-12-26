import { describe, it, expect } from 'vitest';
import dados from '../dados/checklist.json';
import { problemasDoChecklist } from '../dados/validarChecklist.js';
import * as E from '../../painel/edicao.js';
import { listarMudancas } from '../../painel/historico.js';

const base = E.normalizar(dados);
const item = (c, id) => c.itens.find(i => i.id === id);
const ids = c => c.itens.map(i => i.id);

describe('Edição do checklist', () => {
  it('arrumar a versão 1.0 não muda nada nela', () => {
    expect(base.secoes).toEqual(dados.secoes);
    expect(base.itens).toEqual(dados.itens);
    expect(listarMudancas(dados, base)).toEqual([]);
  });

  it('nenhuma operação altera o conteúdo recebido', () => {
    const copia = JSON.stringify(base);
    E.mudarItem(base, 1, { pergunta: 'x' }); E.moverItem(base, 2, 1); E.arquivarItem(base, 1002); E.criarSecao(base, 'S'); E.moverSecao(base, 1, 1);
    expect(JSON.stringify(base)).toBe(copia);
  });

  it('código nunca é reaproveitado, nem depois de arquivar ou voltar a uma versão antiga', () => {
    const { conteudo: c1, id: a } = E.criarItem(base, { secaoId: 1, subgrupo: 'Novo' });
    expect(a).toBe(1029);
    const { id: b } = E.criarItem(E.arquivarItem(c1, a), { secaoId: 1, subgrupo: 'Novo' });
    expect(b).toBe(1030);
    const volta = E.juntarHistorico(dados, [dados, c1]);
    expect(volta.itens).toEqual(dados.itens);
    expect(volta.arquivados.map(i => i.id)).toEqual([a]);
    expect(E.criarItem(volta, { secaoId: 1, subgrupo: 'X' }).id).toBe(1030);
    expect(E.criarSecao(E.juntarHistorico(dados, [E.criarSecao(base, 'S').conteudo]), 'T').id).toBe(13);
  });

  it('mover: dentro do grupo, para outro grupo, e grupos e seções inteiros', () => {
    const [x, y] = base.itens.filter(i => i.subgrupo === 'Calçada e Faixa Livre').map(i => i.id);
    const trocado = E.moverItem(base, x, 1);
    expect(ids(trocado).indexOf(y)).toBe(ids(base).indexOf(x));
    expect(E.moverItem(base, x, -1)).toBe(base);

    const levado = E.levarItem(base, x, 6, 'Refeitório/Cantina');
    expect(item(levado, x)).toMatchObject({ secaoId: 6, subgrupo: 'Refeitório/Cantina' });
    const grupos = E.gruposDaSecao(base, 1);
    expect(E.gruposDaSecao(E.moverGrupo(base, 1, grupos[0], 1), 1).slice(0, 2)).toEqual([grupos[1], grupos[0]]);

    const s = E.moverSecao(base, 1, 1);
    expect(s.secoes.slice(0, 2).map(x => [x.id, x.nome])).toEqual([[2, '1. Circulação Horizontal Interna'], [1, '2. Acesso Externo']]);
    expect(s.itens[0].secaoId).toBe(2);
    for (const c of [trocado, levado, s]) expect(problemasDoChecklist(c)).toEqual([]);
  });

  it('triagens: as listas acompanham as escolhas, com uma ou várias', () => {
    const uma = E.mudarItem(base, 1, { dependeDe: [1001] });
    expect(item(uma, 1).dependeDe).toBe(1001);
    expect(item(uma, 1001).dependentes).toContain(1);
    const varias = E.mudarItem(base, 1, { dependeDe: [1001, 1002] });
    expect(item(varias, 1001).dependentes).not.toContain(1);
    const sem = E.arquivarItem(base, 1002);
    expect(item(sem, 12).dependeDe).toBeNull();
    expect(item(sem, 24).dependeDe).toBe(1003);
    expect(item(sem, 1003).dependentes).toContain(24);
    for (const c of [uma, varias, sem]) expect(problemasDoChecklist(c)).toEqual([]);
  });

  it('pergunta com outro sentido vira outra, no mesmo lugar, e a antiga é arquivada como era', () => {
    const editado = E.mudarItem(base, 1002, { pergunta: 'Outra coisa?' });
    const { conteudo, id } = E.substituirItem(editado, 1002, item(base, 1002));
    expect(ids(conteudo).indexOf(id)).toBe(ids(base).indexOf(1002));
    expect(conteudo.arquivados[0].pergunta).toBe(item(base, 1002).pergunta);
    expect(item(conteudo, 12).dependeDe).toBe(id);
    expect(item(conteudo, 24).dependeDe).toEqual([id, 1003]);
    expect(problemasDoChecklist(conteudo)).toEqual([]);
  });

  it('arquivar e restaurar volta ao grupo; seção com perguntas não é removida', () => {
    const volta = E.restaurarItem(E.arquivarItem(base, 5), 5);
    expect(item(volta, 5)).toMatchObject({ secaoId: 1, subgrupo: item(base, 5).subgrupo });
    expect(volta.arquivados).toEqual([]);
    expect(E.removerSecao(base, 1)).toBe(base);
  });

  it('acusa o que impede publicar', () => {
    const sem = () => 'descrição';
    expect(E.problemasParaPublicar(base, sem)).toEqual([]);
    const vazia = E.criarItem(base, { secaoId: 1, subgrupo: 'G' }).conteudo;
    expect(E.problemasParaPublicar(vazia, sem).join()).toMatch(/sem texto/);
    const triagem = E.criarItem(base, { secaoId: 1, subgrupo: 'G', tipo: 'triagem' });
    expect(E.problemasParaPublicar(E.mudarItem(triagem.conteudo, triagem.id, { pergunta: 'Há?' }), sem).join()).toMatch(/não controla nenhuma/);
    expect(E.problemasParaPublicar(E.mudarItem(base, 1, { imagem: 'p-a.webp' }), () => '').join()).toMatch(/sem descrição/);
    expect(E.problemasParaPublicar(E.criarSecao(base, 'Nova').conteudo, sem).join()).toMatch(/vazia/);
  });

  it('compara e sugere o resumo', () => {
    let c = E.criarItem(base, { secaoId: 8, subgrupo: 'Barras de Apoio' }).conteudo;
    c = E.arquivarItem(E.mudarItem(E.moverSecao(c, 11, -1), 1, { dica: 'Outra' }), 5);
    const d = E.comparar(base, c);
    expect([d.novas.length, d.arquivadas.length, d.alteradas.map(a => a.campos), d.ordemMudou]).toEqual([1, 1, [['dica']], true]);
    expect(E.resumoSugerido(d, c)).toBe('1 pergunta nova em Sanitários e Vestiários.\n1 pergunta retirada.\nOrientações atualizadas em 1 pergunta.\nOrdem das perguntas ajustada.');
    expect(E.proximaVersao(['1.0', '1.9', '1.10'])).toBe('1.11');
  });
});
