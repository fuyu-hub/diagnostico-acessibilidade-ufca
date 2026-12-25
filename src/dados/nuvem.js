// Conexão com o Firebase (Escopo 09, Etapa 3). É o único arquivo que importa o SDK:
// as telas e os outros módulos de dados usam só as funções daqui.
//
// O SDK é carregado sob demanda, na primeira vez que alguma função de nuvem é usada,
// para não pesar na abertura do app. Sem as variáveis VITE_FIREBASE_* (.env.local),
// `nuvemDisponivel()` é falso e o app funciona como antes, só no aparelho.

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// `npm run dev:emulador` (arquivo .env.emulador): usa o Firebase local, sem tocar no projeto real
const EMULADOR = import.meta.env.VITE_FIREBASE_EMULADOR === '1';
// Outra porta, se a 8080 estiver ocupada por outro programa
const PORTA_EMULADOR = Number(import.meta.env.VITE_FIREBASE_EMULADOR_PORTA) || 8080;

export function nuvemDisponivel() {
  return Boolean(config.apiKey && config.projectId && config.appId);
}

let conexao = null;

/**
 * Conecta ao Firebase e entra com a identificação anônima, reaproveitando a deste
 * aparelho se já existir. Devolve `{ db, uid, fs }`, em que `fs` são as funções do Firestore.
 */
export function conectarNuvem() {
  if (!nuvemDisponivel()) {
    return Promise.reject(new Error('O servidor não está configurado neste app.'));
  }

  if (!conexao) {
    conexao = (async () => {
      const [{ initializeApp }, auth, fs] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
        import('firebase/firestore'),
      ]);

      const app = initializeApp(config);
      // Cache em IndexedDB: guarda as escritas feitas sem internet e as envia depois
      const db = fs.initializeFirestore(app, {
        localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
      });

      const autenticacao = auth.getAuth(app);
      if (EMULADOR) {
        fs.connectFirestoreEmulator(db, '127.0.0.1', PORTA_EMULADOR);
        auth.connectAuthEmulator(autenticacao, 'http://127.0.0.1:9099', { disableWarnings: true });
      }
      await autenticacao.authStateReady();
      if (!autenticacao.currentUser) {
        await auth.signInAnonymously(autenticacao);
      }

      return { db, uid: autenticacao.currentUser.uid, fs };
    })();

    // Sem internet na primeira vez: permite tentar de novo depois
    conexao.catch(() => {
      conexao = null;
    });
  }

  return conexao;
}

// ---------- Leitura pública, sem carregar o SDK nem identificar o aparelho ----------

const RAIZ = EMULADOR ? `http://127.0.0.1:${PORTA_EMULADOR}` : 'https://firestore.googleapis.com';

/** Converte o formato tipado da API do Firestore em valores comuns. */
function valorDe(v) {
  if ('mapValue' in v) return camposDe(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(valorDe);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}

const camposDe = (campos = {}) => Object.fromEntries(Object.entries(campos).map(([nome, v]) => [nome, valorDe(v)]));

/** Lê um documento liberado para qualquer pessoa. `null` se ele não existe. */
export async function lerDocumentoPublico(caminho) {
  if (!nuvemDisponivel()) return null;
  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), 20000);
  try {
    const url = `${RAIZ}/v1/projects/${config.projectId}/databases/(default)/documents/${caminho}?key=${config.apiKey}`;
    const resposta = await fetch(url, { cache: 'no-store', signal: controle.signal }).catch(causa => {
      throw new Error('Não foi possível falar com o servidor. Verifique a internet e tente de novo.', { cause: causa });
    });
    if (resposta.status === 404) return null;
    if (!resposta.ok) throw new Error(`Leitura de ${caminho} recusada (${resposta.status}).`);
    return camposDe((await resposta.json()).fields);
  } finally {
    clearTimeout(prazo);
  }
}
