// Restaura um backup do Firestore, feito pelo script do Drive ou pelo "Baixar tudo" do painel.
//
//   node scripts/restaurar-backup.mjs <chave.json> <backup.json>             só mostra o que faria
//   node scripts/restaurar-backup.mjs <chave.json> <backup.json> --gravar    traz o que falta
//
// Opções: --sobrescrever  também troca o que já existe e está diferente
//         --so=coleta     só uma coleção (coleta, checklist_versoes, ...)
//
// A chave da conta de serviço é SEGREDO: nunca no repositório nem em mensagens.
// No emulador: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 e "emulador" no lugar da chave.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const [chave, arquivo, ...opcoes] = process.argv.slice(2);
const sair = mensagem => { console.error(mensagem); process.exit(1); };
if (!chave || !arquivo) sair('Uso: node scripts/restaurar-backup.mjs <chave.json> <backup.json> [--gravar] [--sobrescrever] [--so=colecao]');
const estranha = opcoes.find(o => !/^(--gravar|--sobrescrever|--so=\w+)$/.test(o));
if (estranha) sair(`Opção desconhecida: ${estranha}`);
const gravar = opcoes.includes('--gravar');
const sobrescrever = opcoes.includes('--sobrescrever');
const so = opcoes.find(o => o.startsWith('--so='))?.slice(5);

const backup = JSON.parse(readFileSync(arquivo, 'utf8'));
if (backup.formato !== 'backup-caminho-acessivel' || backup.versao !== 1) sair('Este arquivo não é um backup do Caminho Acessível.');

function data(iso) {
  // O Firestore guarda até o microssegundo, que o Date do JavaScript perderia
  const fracao = (iso.match(/\.(\d+)Z$/)?.[1] ?? '').padEnd(9, '0').slice(0, 9);
  return new Timestamp(Math.floor(Date.parse(iso.replace(/\.\d+Z$/, 'Z')) / 1000), Number(fracao));
}

function valor(v) {
  if ('mapValue' in v) return campos(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(valor);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('timestampValue' in v) return data(v.timestampValue);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}
const campos = (c = {}) => Object.fromEntries(Object.entries(c).map(([nome, v]) => [nome, valor(v)]));

const app = initializeApp(chave === 'emulador' ? { projectId: 'demo-rota' } : { credential: cert(JSON.parse(readFileSync(chave, 'utf8'))) });
const db = getFirestore(app);

const conta = { faltando: 0, diferentes: 0, iguais: 0 };
const gravados = [];
const caminhos = Object.keys(backup.documentos).filter(c => /^(coleta|checklist_\w+)\/[^/]+$/.test(c) && (!so || c.startsWith(`${so}/`)));

for (let i = 0; i < caminhos.length; i += 100) {
  const parte = caminhos.slice(i, i + 100);
  const atuais = await db.getAll(...parte.map(c => db.doc(c)));
  for (const atual of atuais) {
    const dados = campos(backup.documentos[atual.ref.path]);
    if (atual.exists && isDeepStrictEqual(atual.data(), dados)) { conta.iguais += 1; continue; }
    conta[atual.exists ? 'diferentes' : 'faltando'] += 1;
    if (atual.exists && !sobrescrever) continue;
    if (gravar) await atual.ref.set(dados);
    gravados.push(atual.ref.path);
  }
}

console.log(`Backup de ${backup.criadoEm}: ${caminhos.length} documento(s).`);
console.log(`Iguais: ${conta.iguais}. Faltando no servidor: ${conta.faltando}. Diferentes: ${conta.diferentes}${sobrescrever ? '' : ' (mantidos como estão)'}.`);
console.log(gravar ? `Gravados: ${gravados.length}.` : `Simulação: nada foi gravado. Com --gravar, seriam ${gravados.length}.`);
if (caminhos.some(c => c.startsWith('coleta/')) && conta.faltando > 0) {
  console.log('Atenção: vistorias excluídas a pedido depois deste backup voltariam. Confira e exclua de novo pelo painel.');
}
process.exit(0);
