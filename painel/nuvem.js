// Conexão do painel com o Firebase. O painel é outro site: a sessão da equipe não se mistura
// com a identificação anônima do app. A proteção dos dados são as regras (firestore.rules).
import { initializeApp } from 'firebase/app';
import {
  browserSessionPersistence, connectAuthEmulator, initializeAuth, onAuthStateChanged,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
} from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDocFromServer, getDocsFromServer, getFirestore, orderBy, query,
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
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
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

export const excluirDaColeta = id => deleteDoc(doc(db, 'coleta', id));
