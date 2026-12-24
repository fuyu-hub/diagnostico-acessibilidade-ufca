import { describe, it, expect, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import ExcelJS from 'exceljs';
import { CHECKLIST_PADRAO, checklistAtual, checklistDaVistoria, registrarChecklist } from '../dados/checklist.js';
import { montarCopiaPesquisa } from '../dados/coleta.js';
import { gerarPdfVistoria } from '../relatorios/geradorPdf.js';
import { gerarPlanilhaVistoria } from '../relatorios/geradorExcel.js';
import { cadeiaDaRota } from '../utilitarios/navegacao.js';

// Seções trocadas de ordem, uma pergunta arquivada (2) e uma nova (900)
const item = (id, secaoId, pergunta, extra = {}) => ({ id, tipo: 'tecnico', secaoId, subgrupo: 'G', pergunta, dependeDe: null, ...extra });
const NOVA = registrarChecklist({
  secoes: [{ id: 6, nome: '1. Refeitório' }, { id: 1, nome: '2. Acesso', categoria: 'Acesso Externo (novo)' }],
  itens: [item(1, 1, 'Pergunta um'), item(900, 6, 'Pergunta nova')],
}, 'teste');

const vistoria = (versaoChecklist, valores) => ({
  id: 'v', vistoriaId: 'v', nome: 'Escola', cidade: 'Crato', versaoChecklist,
  respostas: Object.fromEntries(Object.entries(valores).map(([id, valor]) => [id, { valor }])),
  dadosVistoria: Object.fromEntries(Object.entries(valores).map(([id, valor]) => [id, { resposta: valor.replace('-', '_') }])),
});

describe('Checklist por versão', () => {
  it('cada vistoria usa a versão em que começou; as novas, a atual', () => {
    expect(checklistDaVistoria({ versaoChecklist: 'teste' })).toBe(NOVA);
    expect(checklistDaVistoria({ versaoChecklist: '1.0' })).toBe(CHECKLIST_PADRAO);
    expect(checklistDaVistoria(null)).toBe(CHECKLIST_PADRAO);
    expect(checklistAtual().versao).toBe('1.0');
  });

  it('uma versão conhecida nunca é trocada', () => {
    expect(registrarChecklist({ secoes: [], itens: [] }, 'teste')).toBe(NOVA);
    expect(registrarChecklist({ secoes: [], itens: [] }, '1.0')).toBe(CHECKLIST_PADRAO);
  });

  it('numeração, progresso, conclusão e navegação seguem a versão', () => {
    expect(NOVA.TODOS_ITENS.map(i => [i.id, NOVA.numeroItem(i)])).toEqual([[900, 1], [1, 2]]);
    expect(NOVA.resumoProgresso({ 900: { valor: 'conforme' } })).toMatchObject({ total: 2, respondidos: 1, proximoIndice: 1 });
    const completa = { 1: { valor: 'conforme' }, 900: { valor: 'conforme' } };
    expect(NOVA.calcularStatusVistoria(completa)).toBe('concluida');
    expect(CHECKLIST_PADRAO.calcularStatusVistoria(completa)).toBe('em_andamento');
    expect(cadeiaDaRota('/checklist/x/item/1', '', NOVA)).toContain('/checklist/x/itens?secao=6');
    expect(cadeiaDaRota('/checklist/x/item/1')).toContain('/checklist/x/itens?secao=1');
  });

  it('a nota enviada à pesquisa conta os itens da versão', () => {
    const v = vistoria('teste', { 1: 'conforme', 900: 'nao-conforme' });
    expect(montarCopiaPesquisa(v)).toMatchObject({ versaoChecklist: 'teste', resultado: { nota: 5 } });
    expect(montarCopiaPesquisa({ ...v, versaoChecklist: '1.0' }).resultado.nota).toBe(10);
  });

  it('PDF e Excel usam as perguntas e as categorias da versão', async () => {
    globalThis.document ??= { createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } };
    const v = vistoria('teste', { 1: 'conforme', 900: 'nao-conforme' });
    const pdf = (await gerarPdfVistoria(v)).doc.output();
    expect(pdf).toContain('Pergunta nova');
    expect(pdf).toContain('Acesso Externo');

    let arquivo;
    const espia = vi.spyOn(URL, 'createObjectURL').mockImplementation(b => { arquivo = b; return 'blob:x'; });
    await gerarPlanilhaVistoria(v);
    espia.mockRestore();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await arquivo.arrayBuffer());
    const linha = n => ['B', 'C', 'D', 'F', 'G'].map(c => wb.worksheets[0].getCell(`${c}${n}`).value || '');
    expect(linha(13)).toEqual(['Refeitório', 1, 'Pergunta nova', '', 'X']);
    expect(linha(14)).toEqual(['Acesso Externo (novo)', 2, 'Pergunta um', 'X', '']);
    expect(wb.worksheets[1].getCell('B4').value).toBe('Refeitório');
    expect(wb.worksheets[1].getCell('B5').value).toBe('Acesso Externo (novo)');
  });

  it('nenhuma tela ou relatório usa a lista fixa em vez da versão da vistoria', () => {
    const raiz = new URL('../', import.meta.url);
    const culpados = readdirSync(raiz, { recursive: true })
      .map(f => String(f).replaceAll('\\', '/'))
      .filter(f => /\.jsx?$/.test(f) && !f.startsWith('testes/') && !['dados/checklist.js', 'utilitarios/navegacao.js'].includes(f))
      .filter(f => /CHECKLIST_PADRAO|checklist\.json/.test(readFileSync(new URL(f, raiz), 'utf8')));
    expect(culpados).toEqual([]);
  });
});
