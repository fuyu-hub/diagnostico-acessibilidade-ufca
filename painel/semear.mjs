// Dados fictícios para testar o painel no emulador. Nunca toca no projeto real.
// Uso: npm run emuladores (em outro terminal) e npm run painel:semear
import { readFileSync } from 'node:fs';

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
const { initializeApp } = await import('firebase-admin/app');
const { getAuth } = await import('firebase-admin/auth');
const { getFirestore } = await import('firebase-admin/firestore');

const app = initializeApp({ projectId: 'demo-rota' });
const CONTAS = [
  { uid: 'painel-admin', email: 'admin@exemplo.test', password: 'senha-de-teste' },
  { uid: 'painel-intruso', email: 'intruso@exemplo.test', password: 'senha-de-teste' },
];
for (const { uid, ...conta } of CONTAS) {
  await getAuth(app).updateUser(uid, conta).catch(() => getAuth(app).createUser({ uid, ...conta }));
}

const db = getFirestore(app);
await db.doc('equipe/painel-admin').set({});

const { itens } = JSON.parse(readFileSync(new URL('../src/dados/checklist.json', import.meta.url), 'utf8'));
const tecnicos = itens.filter(i => i.tipo === 'tecnico');
const exemplos = [
  ['Rua das Flores, 100', 'Centro', 'Crato, CE', 'Estadual', 2],
  ['Av. Principal, 2500', 'Triângulo', 'Juazeiro do Norte, CE', 'Municipal', 5],
  ['Rua Nova, 15', 'Lagoa Seca', 'Juazeiro do Norte, CE', 'Federal', 12],
  // Mesmo local do primeiro, vistoriado de novo depois
  ['R. das Flores, nº 100', 'Centro', 'Crato', 'Estadual', 4],
  // Outro bloco no mesmo endereço, e um endereço escrito pela metade
  ['Rua Nova, 15', 'Lagoa Seca', 'Juazeiro do Norte, CE', 'Federal', 3, 'Bloco B'],
  ['Principal, 2500', 'Triângulo', 'Juazeiro do Norte', 'Municipal', 6],
  // Sem número: nunca são tratados como o mesmo local
  ['Zona rural, s/n', '', 'Barbalha, CE', 'Municipal', 2],
  ['Zona rural, s/n', '', 'Barbalha, CE', 'Municipal', 3],
];
for (const [n, [endereco, bairro, cidade, rede, ritmo, predio = '']] of exemplos.entries()) {
  await db.doc(`coleta/exemplo-${n + 1}`).set({
    uidAutor: 'aparelho-exemplo', enviadaEm: new Date(Date.UTC(2026, 11, 20 + n, 15)),
    versaoTermo: '3.1', versaoChecklist: '1.0', versaoApp: '1.0.0',
    ficha: { endereco, bairro, cidade, rede, nivelEnsino: n % 2 ? ['Fundamental', 'Médio'] : ['Médio'], numAlunos: '300', numPavimentos: '1', predio, data: `2026-12-${20 + n}` },
    triagem: {}, resultado: {},
    respostas: Object.fromEntries(tecnicos.map((i, k) => [i.id, k % 7 === 0 ? 'nao_aplica' : k % ritmo === 0 ? 'nao_conforme' : 'conforme'])),
  });
}
const DIA = 86400000;
for (const [n, [endereco, respondidos, dias]] of [['Rua do Teste, 1', 87, 0], ['Rua do Teste, 2', 12, 20], ['Rua do Teste, 3', 0, 2]].entries()) {
  await db.doc(`progresso/aberta-${n + 1}`).set({
    uidAutor: 'aparelho-exemplo', atualizadaEm: new Date(), versaoTermo: '3.2', respondidos, total: tecnicos.length,
    ficha: { endereco, bairro: 'Centro', cidade: 'Crato, CE' },
    iniciadaEm: new Date(Date.now() - (dias + 1) * DIA).toISOString(), editadaEm: new Date(Date.now() - dias * DIA).toISOString(),
  });
}
console.log('Pronto: 8 vistorias fictícias e 3 em andamento; contas em painel/semear.mjs.');
