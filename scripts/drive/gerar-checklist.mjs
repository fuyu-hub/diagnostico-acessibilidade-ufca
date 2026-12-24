// Gera Checklist.gs (perguntas usadas no PDF) a partir do checklist do app.
// Uso: node scripts/drive/gerar-checklist.mjs — e colar o resultado no Apps Script.
import { readFileSync, writeFileSync } from 'node:fs';

const { secoes, itens } = JSON.parse(readFileSync(new URL('../../src/dados/checklist.json', import.meta.url), 'utf8'));
const reduzido = secoes.map(s => ({
  nome: s.nome,
  itens: itens.filter(i => i.secaoId === s.id && i.tipo === 'tecnico').map(i => [i.id, i.pergunta]),
}));
writeFileSync(new URL('./Checklist.gs', import.meta.url),
  `// Gerado por gerar-checklist.mjs. Não editar à mão.\nconst CHECKLIST = ${JSON.stringify(reduzido, null, 1)};\n`);
