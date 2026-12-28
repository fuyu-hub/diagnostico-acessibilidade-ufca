// Conexão do painel com o Firebase. O painel é outro site: a sessão da equipe não se mistura
// com a identificação anônima do app. A proteção dos dados são as regras (firestore.rules).
import { initializeApp } from 'firebase/app';
import {
  browserSessionPersistence, connectAuthEmulator, initializeAuth, onAuthStateChanged,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
} from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDocFromServer, getDocsFromServer, getFirestore, orderBy, query,
  runTransaction, serverTimestamp, setDoc,
} from 'firebase/firestore';

const env = import.meta.env;
const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
});
// A sessão acaba ao fechar a aba: a conta é uma só, e o computador pode ser compartilhado
const auth = initializeAuth(app, { persistence: browserSessionPersistence });
const db = getFirestore(app);

if (env.VITE_FIREBASE_EMULADOR === '1') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', Number(env.VITE_FIREBASE_EMULADOR_PORTA) || 8080);
}

export const observarSessao = fn => onAuthStateChanged(auth, fn);
export const entrar = (email, senha) => signInWithEmailAndPassword(auth, email, senha);
export const sair = () => signOut(auth);
export const pedirNovaSenha = email => sendPasswordResetEmail(auth, email);

/** A conta está cadastrada em `equipe`? */
export const ehDaEquipe = async uid => (await getDocFromServer(doc(db, 'equipe', uid))).exists();

/** Vistorias recebidas, da mais recente para a mais antiga. */
export async function listarColeta() {
  const { docs } = await getDocsFromServer(query(collection(db, 'coleta'), orderBy('enviadaEm', 'desc')));
  return docs.map(d => {
    const dados = d.data();
    return { ...dados, id: d.id, enviadaEm: dados.enviadaEm?.toDate?.().toISOString() ?? '' };
  });
}

/** Grava uma vistoria antiga. Uma de cada vez: a cópia para o Drive segue a ordem de chegada. */
export const importarParaColeta = (id, copia) => setDoc(doc(db, 'coleta', id), {
  ...copia, origem: 'importada', uidAutor: auth.currentUser.uid, enviadaEm: serverTimestamp(),
});

/** Vistorias começadas e não concluídas, da alteração mais recente para a mais antiga. */
export async function listarProgresso() {
  const { docs } = await getDocsFromServer(collection(db, 'progresso'));
  return docs.map(d => ({ ...d.data(), id: d.id }))
    .sort((a, b) => String(b.editadaEm).localeCompare(String(a.editadaEm)));
}

export const excluirProgresso = id => deleteDoc(doc(db, 'progresso', id));

export const excluirDaColeta = id => deleteDoc(doc(db, 'coleta', id));

// ---------- Checklist: versões, rascunho e imagens ----------

const emIso = t => t?.toDate?.().toISOString() ?? '';
const refAtual = doc(db, 'checklist_publicado', 'atual');
const refRascunho = doc(db, 'checklist_rascunho', 'atual');

/** Versões publicadas, com o conteúdo, e qual está valendo (`null` se só existe a 1.0 do app). */
export async function lerVersoes() {
  const [atual, { docs }] = await Promise.all([getDocFromServer(refAtual), getDocsFromServer(collection(db, 'checklist_versoes'))]);
  return {
    atual: atual.exists() ? atual.data().versao : null,
    versoes: docs.map(d => ({ ...d.data(), conteudo: JSON.parse(d.data().conteudo), publicadaEm: emIso(d.data().publicadaEm) })),
  };
}

export async function lerRascunho() {
  const d = await getDocFromServer(refRascunho);
  if (!d.exists()) return null;
  // Rascunho de antes do registro de edições não tem `edicoes`
  return { ...d.data(), conteudo: JSON.parse(d.data().conteudo), edicoes: JSON.parse(d.data().edicoes ?? '[]'), salvoEm: emIso(d.data().salvoEm) };
}

/** Outra aba salvou antes: seguir apagaria o que ela fez. */
export class Conflito extends Error {}

/** Grava por cima da revisão que esta aba conhece (0: ainda não há rascunho) e devolve a nova. */
export const salvarRascunho = (conteudo, edicoes, base, revisao) => runTransaction(db, async t => {
  const d = await t.get(refRascunho);
  if ((d.exists() ? d.data().revisao : 0) !== revisao) throw new Conflito();
  t.set(refRascunho, { conteudo: JSON.stringify(conteudo), edicoes: JSON.stringify(edicoes), base, revisao: revisao + 1, salvoEm: serverTimestamp() });
  return revisao + 1;
});

export const descartarRascunho = () => deleteDoc(refRascunho);

/**
 * Publica uma versão e aponta os apps para ela, tudo ou nada. `esperada` é a versão que valia
 * quando quem edita comparou as mudanças; `null` se nenhuma.
 */
export const publicarVersao = ({ versao, formato, conteudo, resumo, esperada, apagarRascunho }) => runTransaction(db, async t => {
  const atual = await t.get(refAtual);
  if ((atual.exists() ? atual.data().versao : null) !== esperada) throw new Conflito();
  const dados = { versao, formato, resumo, publicadaEm: serverTimestamp() };
  const historico = [{ versao, resumo, publicadaEm: new Date().toISOString() }, ...(atual.data()?.historico ?? [])].slice(0, 100);
  t.set(doc(db, 'checklist_versoes', versao), { ...dados, conteudo: JSON.stringify(conteudo) });
  t.set(refAtual, { ...dados, historico });
  if (apagarRascunho) t.delete(refRascunho);
});

export async function enviarImagem(extensao, base64) {
  const nome = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.${extensao}`;
  await setDoc(doc(db, 'checklist_imagens', nome), { dados: base64, criadaEm: serverTimestamp() });
  return nome;
}

// ---------- Cópias de segurança ----------

export async function lerUltimoBackup() {
  const d = await getDocFromServer(doc(db, 'sistema', 'backup'));
  return d.exists() ? { feitoEm: emIso(d.data().feitoEm), vistorias: d.data().vistorias } : null;
}

const RAIZ = env.VITE_FIREBASE_EMULADOR === '1' ? `http://127.0.0.1:${Number(env.VITE_FIREBASE_EMULADOR_PORTA) || 8080}` : 'https://firestore.googleapis.com';

/** Mesmo arquivo do backup semanal (scripts/drive/Manutencao.gs), lido por scripts/restaurar-backup.mjs. */
export async function baixarTudo() {
  // Pela API direta, os campos já vêm no formato original, com o tipo de cada um
  const token = await auth.currentUser.getIdToken();
  const ler = async caminho => {
    const r = await fetch(`${RAIZ}/v1/projects/${env.VITE_FIREBASE_PROJECT_ID}/databases/(default)/documents/${caminho}`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`Leitura recusada (${r.status}).`);
    return r.json();
  };
  const documentos = {};
  const guardar = d => { if (d) documentos[d.name.split('/').slice(-2).join('/')] = d.fields || {}; };
  for (const [colecao, porPagina] of [['coleta', 300], ['checklist_versoes', 20], ['checklist_imagens', 20]]) {
    let pagina = '';
    do {
      const r = await ler(`${colecao}?pageSize=${porPagina}${pagina && `&pageToken=${encodeURIComponent(pagina)}`}`);
      (r?.documents ?? []).forEach(guardar);
      pagina = r?.nextPageToken ?? '';
    } while (pagina);
  }
  guardar(await ler('checklist_publicado/atual'));
  guardar(await ler('checklist_rascunho/atual'));
  return { formato: 'backup-caminho-acessivel', versao: 1, criadoEm: new Date().toISOString(), documentos };
}

export async function lerImagem(nome) {
  const d = await getDocFromServer(doc(db, 'checklist_imagens', nome));
  return d.exists() ? d.data().dados : null;
}
