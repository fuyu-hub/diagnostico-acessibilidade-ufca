// Vistoria em grupo (Escopo 09, Etapa 5).
//
// Cada aparelho grava a própria cópia das respostas em grupos/{codigo}/participantes/{uid},
// sem fotos, e escuta as cópias dos outros. O que chega é mesclado no aparelho (mescla.js)
// e só é salvo se algo mudou de fato, para dois aparelhos não ficarem reenviando a mesma
// coisa um para o outro. As fotos ficam em cada aparelho: a mescla nunca as apaga.
// O código do grupo é o segredo do link: quem o tem pode entrar e editar.

import { mesclarCopias, opcoesDoItem } from './mescla.js';
import { listarFotos, camposFotos } from './fotos.js';
import { obterAutorLocal } from './identidade.js';

const ESPERA_ENVIO = 3000;
const PRAZO_REDE = 15000;

/** Código aleatório de 128 bits em base64url (22 caracteres). */
export function gerarCodigoGrupo() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function linkDoGrupo(codigo, origem = globalThis.location?.origin || '') {
  return `${origem}/grupo/${codigo}`;
}

/** Código do grupo dentro de um link `/grupo/<codigo>` (lido no QR code ou colado), ou `null`. */
export function extrairCodigoGrupo(texto) {
  const achado = String(texto || '').match(/\/grupo\/([A-Za-z0-9_-]{22,})/);
  return achado ? achado[1] : null;
}

const CAMPOS_FICHA = ['nome', 'cidade', 'endereco', 'predio', 'bairro', 'rede', 'nivelEnsino', 'numAlunos',
  'numPavimentos', 'anoConstrucao', 'data', 'dataTermino', 'horarioInicio', 'horarioTermino'];

/** Ficha da escola compartilhada com o grupo. Os avaliadores de cada aparelho ficam de fora. */
export function fichaDoGrupo(vistoria) {
  const inst = vistoria.instituicao || {};
  const ficha = {};
  for (const campo of CAMPOS_FICHA) {
    if (inst[campo] !== undefined && inst[campo] !== null) ficha[campo] = inst[campo];
  }
  return ficha;
}

/** Respostas como vão para o servidor: sem fotos e sem campos indefinidos. */
export function copiaParaGrupo(dadosVistoria = {}) {
  const respostas = {};
  for (const [id, valor] of Object.entries(dadosVistoria)) {
    if (!valor) continue;
    const { foto: _foto, fotos: _fotos, ...resto } = valor;
    respostas[id] = JSON.parse(JSON.stringify(resto));
  }
  return respostas;
}

function estavel(valor) {
  if (Array.isArray(valor)) return valor.map(estavel);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.keys(valor).sort().map(k => [k, estavel(valor[k])]));
  }
  return valor;
}

function comFotosLocais(mesclado, dadosLocais) {
  for (const id of Object.keys(mesclado)) {
    mesclado[id] = { ...mesclado[id], ...camposFotos(listarFotos(dadosLocais?.[id])) };
  }
  return mesclado;
}

/**
 * Junta as cópias recebidas às respostas deste aparelho.
 * @returns {object|null} as respostas novas, ou `null` se nada mudou
 */
export function aplicarCopiasRemotas(dadosLocais = {}, copiasRemotas = []) {
  const atual = comFotosLocais(mesclarCopias([dadosLocais]), dadosLocais);
  const novo = comFotosLocais(mesclarCopias([dadosLocais, ...copiasRemotas]), dadosLocais);
  return JSON.stringify(estavel(novo)) === JSON.stringify(estavel(atual)) ? null : novo;
}

function comPrazo(promessa, mensagem) {
  let timer;
  const prazo = new Promise((_, rejeitar) => {
    timer = setTimeout(() => rejeitar(new Error(mensagem)), PRAZO_REDE);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(timer));
}

const SEM_INTERNET = 'Sem resposta do servidor. Confira a internet e tente de novo.';

const mesmoRegistro = (a, b) => a.autor === b.autor && a.atualizadaEm === b.atualizadaEm;

/**
 * Quantas respostas dadas neste aparelho ainda não aparecem em nenhuma cópia do servidor.
 * @param {object[]} copias - respostas de todos os participantes, inclusive a deste aparelho
 */
export function contarRetidas(dadosLocais = {}, copias = [], autorLocal = obterAutorLocal()) {
  return Object.entries(dadosLocais).filter(([id, valor]) => (
    valor?.atualizadaEm && valor.autor === autorLocal &&
    !copias.some(copia => opcoesDoItem(copia?.[id]).some(r => mesmoRegistro(r, valor)))
  )).length;
}

function exigirInternet() {
  if (globalThis.navigator?.onLine === false) {
    throw new Error('Para compartilhar ou entrar em uma vistoria em grupo, é preciso internet.');
  }
}

/** Quantas fotos este aparelho tem em cada item: `{ itemId: n }`. As fotos em si não saem do aparelho. */
export function contarFotos(dadosVistoria = {}) {
  const contagem = {};
  for (const [id, valor] of Object.entries(dadosVistoria)) {
    const n = listarFotos(valor).length;
    if (n > 0) contagem[id] = n;
  }
  return contagem;
}

function copiaDoParticipante(nome, dadosVistoria, fs, inicial = false) {
  return {
    nome: String(nome).trim().slice(0, 60),
    autor: obterAutorLocal(),
    respostas: copiaParaGrupo(dadosVistoria),
    fotos: contarFotos(dadosVistoria),
    ultimaSincronizacao: fs.serverTimestamp(),
    ...(inicial ? { entrouEm: fs.serverTimestamp() } : {}),
  };
}

/** Cria o grupo de uma vistoria. Devolve o campo `grupo` a gravar na vistoria. */
export async function criarGrupo(vistoria, nome, conectar) {
  exigirInternet();
  const { db, fs, uid } = await comPrazo(conectar(), SEM_INTERNET);
  const codigo = gerarCodigoGrupo();

  await comPrazo(fs.setDoc(fs.doc(db, 'grupos', codigo), {
    vistoriaId: vistoria.vistoriaId,
    criadoPor: uid,
    criadoEm: fs.serverTimestamp(),
    status: 'aberta',
    versaoChecklist: vistoria.versaoChecklist || '1.0',
    ficha: fichaDoGrupo(vistoria),
    blocoAvaliado: String(vistoria.blocoAvaliado || 'Vistoria').slice(0, 200),
  }), SEM_INTERNET);

  await comPrazo(fs.setDoc(
    fs.doc(db, 'grupos', codigo, 'participantes', uid),
    copiaDoParticipante(nome, vistoria.dadosVistoria, fs, true),
  ), SEM_INTERNET);

  return { codigo, nome: String(nome).trim(), papel: 'responsavel', entrouEm: new Date().toISOString() };
}

/** Lê os dados públicos do grupo para mostrar antes de entrar. */
export async function lerGrupo(codigo, conectar) {
  exigirInternet();
  const { db, fs } = await comPrazo(conectar(), SEM_INTERNET);
  const snap = await comPrazo(fs.getDoc(fs.doc(db, 'grupos', codigo)), SEM_INTERNET);
  if (!snap.exists()) throw new Error('Este link não leva a nenhuma vistoria. Peça um novo link a quem compartilhou.');
  return snap.data();
}

/** Cópia que este aparelho já tinha no grupo, ou `null` se nunca entrou. */
async function lerPropriaCopia(ref, fs) {
  try {
    const snap = await comPrazo(fs.getDocFromServer(ref), SEM_INTERNET);
    return snap.exists() ? snap.data() : null;
  } catch (err) {
    // As regras só deixam ler quem já participa: a recusa quer dizer que é a primeira entrada
    if (err?.code === 'permission-denied') return null;
    throw err;
  }
}

/**
 * Entra no grupo: grava a própria cópia e baixa as dos outros. Quem está voltando (excluiu a
 * vistoria e abriu o link de novo) parte da cópia que já estava no servidor, sem apagá-la.
 * @param {Function} obterDadosLocais - recebe o id da vistoria e devolve as respostas já neste aparelho
 * @returns {{ grupoDoc, copias, grupo }} `copias` inclui a própria; `grupo` vai para a vistoria local
 */
export async function entrarNoGrupo(codigo, nome, conectar, obterDadosLocais = () => ({})) {
  const grupoDoc = await lerGrupo(codigo, conectar);
  if (grupoDoc.status !== 'aberta') {
    throw new Error('Quem compartilhou fechou este grupo. Para entrar, peça para reabrir.');
  }

  const { db, fs, uid } = await conectar();
  const ref = fs.doc(db, 'grupos', codigo, 'participantes', uid);
  const anterior = await lerPropriaCopia(ref, fs);
  const locais = obterDadosLocais(grupoDoc.vistoriaId) || {};
  const respostas = aplicarCopiasRemotas(locais, [anterior?.respostas || {}]) || locais;
  const copia = { ...copiaDoParticipante(nome, respostas, fs, !anterior), ...(anterior ? { saiuEm: fs.deleteField() } : {}) };
  await comPrazo(anterior
    ? fs.setDoc(ref, copia, { mergeFields: Object.keys(copia) })
    : fs.setDoc(ref, copia), SEM_INTERNET);

  const snap = await comPrazo(fs.getDocs(fs.collection(db, 'grupos', codigo, 'participantes')), SEM_INTERNET);
  const copias = snap.docs.map(d => d.data().respostas || {});

  return {
    grupoDoc,
    copias,
    grupo: {
      codigo,
      nome: String(nome).trim(),
      papel: grupoDoc.criadoPor === uid ? 'responsavel' : 'participante',
      entrouEm: new Date().toISOString(),
    },
  };
}

/**
 * Mantém uma vistoria em grupo sincronizada enquanto o app está aberto.
 * @param {object} opcoes
 * @param {Function} opcoes.obterLocal - devolve a vistoria atual deste aparelho
 * @param {Function} opcoes.aplicarRemoto - recebe as cópias dos outros, para mesclar sobre o estado mais novo
 * @param {Function} opcoes.aoMudarFechamento - recebe se o grupo está fechado, para guardar na vistoria
 * @param {Function} opcoes.aoMudarEstado - recebe o estado para a tela
 */
export function iniciarSincronizacao({ codigo, conectar, obterLocal, aplicarRemoto, aplicarFicha, aoMudarFechamento, aoMudarEstado }) {
  let parado = false;
  let nuvem = null;
  let timer = null;
  let ultimaEnviada = null;
  let fichaNoServidor = null;
  let copiasNoServidor = [];
  const cancelar = [];
  const estado = { participantes: [], pendente: false, semInternet: false, ultimaSincronizacao: null, erro: null, retidas: 0 };

  function emitir(parcial) {
    Object.assign(estado, parcial);
    if (!parado) aoMudarEstado({ ...estado });
  }

  // A mescla é feita por quem guarda o estado: uma resposta dada neste instante não se perde
  function receber(docs, uid) {
    const copias = docs.filter(d => d.id !== uid).map(d => d.data().respostas || {});
    if (copias.length > 0) aplicarRemoto(copias);
  }

  const contarAsRetidas = () => contarRetidas(obterLocal()?.dadosVistoria, copiasNoServidor);

  function enviar() {
    clearTimeout(timer);
    timer = null;
    const local = obterLocal();
    // Grupo concluído: as regras recusam escritas, e o que mudar fica só neste aparelho
    if (estado.status === 'concluida' || (!estado.status && local?.grupo?.fechado)) {
      emitir({ pendente: false, retidas: contarAsRetidas() });
      return Promise.resolve();
    }
    if (!nuvem || !local?.grupo || local.dataUltimaEdicao === ultimaEnviada) return Promise.resolve();
    const { db, fs, uid } = nuvem;
    ultimaEnviada = local.dataUltimaEdicao;
    emitir({ pendente: true });

    // Quem compartilhou leva as mudanças da ficha da escola aos outros
    if (estado.responsavel && fichaNoServidor !== null) {
      const ficha = { ficha: fichaDoGrupo(local), blocoAvaliado: String(local.blocoAvaliado || 'Vistoria').slice(0, 200) };
      if (JSON.stringify(ficha) !== fichaNoServidor) {
        fichaNoServidor = JSON.stringify(ficha);
        fs.updateDoc(fs.doc(db, 'grupos', codigo), ficha).catch(err => console.warn('Ficha do grupo não enviada:', err));
      }
    }

    // mergeFields substitui as respostas inteiras e preserva `entrouEm`
    return fs.setDoc(
      fs.doc(db, 'grupos', codigo, 'participantes', uid),
      copiaDoParticipante(local.grupo.nome, local.dadosVistoria, fs),
      { mergeFields: ['nome', 'autor', 'respostas', 'fotos', 'ultimaSincronizacao'] },
    ).catch(err => {
      ultimaEnviada = null;
      emitir({ erro: err.code || err.message });
    });
  }

  (async () => {
    try {
      nuvem = await conectar();
      if (parado) return;
      const { db, fs, uid } = nuvem;
      const participantes = fs.collection(db, 'grupos', codigo, 'participantes');

      cancelar.push(fs.onSnapshot(participantes, { includeMetadataChanges: true }, snap => {
        const confirmado = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
        copiasNoServidor = snap.docs.map(d => d.data().respostas || {});
        emitir({
          retidas: contarAsRetidas(),
          erro: null,
          pendente: snap.metadata.hasPendingWrites || timer !== null,
          semInternet: snap.metadata.fromCache && globalThis.navigator?.onLine === false,
          ultimaSincronizacao: confirmado ? new Date().toISOString() : estado.ultimaSincronizacao,
          participantes: snap.docs.map(d => {
            const dados = d.data({ serverTimestamps: 'estimate' });
            return {
              uid: d.id,
              nome: dados.nome,
              autor: dados.autor,
              fotos: dados.fotos || {},
              voce: d.id === uid,
              saiu: Boolean(dados.saiuEm),
              ultimaSincronizacao: dados.ultimaSincronizacao?.toDate?.().toISOString() ?? null,
            };
          }),
        });
        receber(snap.docs, uid);
      }, err => emitir({ erro: err.code || err.message })));

      cancelar.push(fs.onSnapshot(fs.doc(db, 'grupos', codigo), snap => {
        if (!snap.exists()) {
          // Grupos parados há meses são apagados do servidor (scripts/drive/Manutencao.gs)
          if (snap.metadata?.fromCache === false) {
            emitir({ status: 'concluida', apagado: true, erro: null });
            aoMudarFechamento?.(true);
          }
          return;
        }
        const g = snap.data();
        const responsavel = g.criadoPor === uid;
        const passouAAberta = g.status === 'aberta' && estado.status !== 'aberta';
        fichaNoServidor = JSON.stringify({ ficha: g.ficha || {}, blocoAvaliado: g.blocoAvaliado || '' });
        emitir({ status: g.status, criadoPor: g.criadoPor, responsavel, erro: g.status === 'concluida' ? null : estado.erro });
        aoMudarFechamento?.(g.status === 'concluida');
        if (!responsavel && aplicarFicha) aplicarFicha(g.ficha || {}, g.blocoAvaliado);
        // Ao abrir o app e quando o grupo é reaberto: leva o que ficou retido neste aparelho
        if (passouAAberta) {
          ultimaEnviada = null;
          enviar();
        }
      }, () => {}));
    } catch (err) {
      emitir({ erro: err.code || err.message, semInternet: globalThis.navigator?.onLine === false });
    }
  })();

  return {
    /** Avisa que a vistoria mudou neste aparelho: envia depois de alguns segundos sem mudanças. */
    avisarMudanca() {
      clearTimeout(timer);
      timer = setTimeout(enviar, ESPERA_ENVIO);
      emitir({ pendente: true });
    },

    /** Botão "Sincronizar agora": envia já e busca as cópias no servidor. */
    async sincronizarAgora() {
      if (globalThis.navigator?.onLine === false) {
        throw new Error('Sem internet. Suas respostas estão salvas neste aparelho e seguem sozinhas quando a conexão voltar.');
      }
      if (!nuvem) nuvem = await comPrazo(conectar(), SEM_INTERNET);
      const { db, fs, uid } = nuvem;
      ultimaEnviada = null;
      await comPrazo(enviar(), SEM_INTERNET);
      const snap = await comPrazo(fs.getDocsFromServer(fs.collection(db, 'grupos', codigo, 'participantes')), SEM_INTERNET);
      receber(snap.docs, uid);
      emitir({ erro: null, ultimaSincronizacao: new Date().toISOString() });
    },

    /** Envia o que estiver esperando, sem aguardar (ao esconder ou fechar o app). */
    descarregar() {
      if (timer) enviar();
    },

    parar() {
      parado = true;
      clearTimeout(timer);
      cancelar.forEach(fn => fn());
    },
  };
}

/** Conclui (fecha para edição) ou reabre o grupo. Só quem compartilhou consegue. */
export async function mudarStatusGrupo(codigo, status, conectar) {
  exigirInternet();
  const { db, fs } = await comPrazo(conectar(), SEM_INTERNET);
  await comPrazo(fs.updateDoc(fs.doc(db, 'grupos', codigo), { status }), SEM_INTERNET);
}

/**
 * Sai do grupo: envia o que faltar e marca a cópia, que some da lista mas continua valendo
 * para os outros. Sem internet, a fila do Firestore leva a saída quando a conexão voltar.
 */
export async function sairDoGrupo(vistoria, conectar) {
  const { db, fs, uid } = await conectar();
  const ref = fs.doc(db, 'grupos', vistoria.grupo.codigo, 'participantes', uid);
  const saida = { saiuEm: fs.serverTimestamp() };
  if (vistoria.grupo.fechado) return fs.updateDoc(ref, saida);
  const copia = { ...copiaDoParticipante(vistoria.grupo.nome, vistoria.dadosVistoria, fs), ...saida };
  try {
    return await fs.setDoc(ref, copia, { mergeFields: Object.keys(copia) });
  } catch (err) {
    // O grupo fechou sem este aparelho saber: ainda dá para marcar a saída
    if (err?.code !== 'permission-denied') throw err;
    return fs.updateDoc(ref, saida);
  }
}

/**
 * Quantas respostas de cada pessoa valem hoje na vistoria, para mostrar quem fez quanto.
 * Em divergência conta a que aparece na tela. `outras`: de quem já saiu ou de antes do grupo.
 * @returns {{ total: number, porAutor: Record<string, number>, outras: number }}
 */
export function contarPorPessoa(dadosVistoria = {}, itens = [], participantes = []) {
  const porAutor = Object.fromEntries(participantes.map(p => [p.autor, 0]));
  let total = 0;
  let outras = 0;
  for (const { id } of itens) {
    const valor = dadosVistoria[id];
    if (!valor?.resposta) continue;
    total += 1;
    if (valor.autor in porAutor) porAutor[valor.autor] += 1;
    else outras += 1;
  }
  return { total, porAutor, outras };
}

/** Nome de quem deu uma resposta, pelos participantes do grupo, inclusive quem já saiu. */
export function nomeDoAutor(autor, participantes = [], autorLocal = obterAutorLocal()) {
  if (autor && autor === autorLocal) return 'Você';
  return participantes.find(p => p.autor === autor)?.nome || 'Outra pessoa';
}

/**
 * Itens com foto em outro aparelho que não chegou a este. Quem saiu não tem mais as fotos para enviar.
 * @returns {{ itemId: string, nomes: string[] }[]}
 */
export function fotosFaltando(dadosLocais = {}, participantes = []) {
  const faltando = {};
  for (const p of participantes) {
    if (p.voce || p.saiu) continue;
    for (const [id, n] of Object.entries(p.fotos || {})) {
      if (listarFotos(dadosLocais[id]).length < n) {
        (faltando[id] ||= []).push(p.nome);
      }
    }
  }
  return Object.entries(faltando).map(([itemId, nomes]) => ({ itemId, nomes }));
}

// ---- Pacote de fotos: as fotos passam de um aparelho a outro por arquivo, nunca pelo servidor ----

export const FORMATO_PACOTE_FOTOS = 'fotos-vistoria-ufca';

/** Arquivo com as fotos deste aparelho para uma vistoria. */
export function montarPacoteFotos(vistoria, nome) {
  const fotos = {};
  for (const [id, valor] of Object.entries(vistoria.dadosVistoria || {})) {
    const lista = listarFotos(valor);
    if (lista.length > 0) fotos[id] = lista;
  }
  return {
    formato: FORMATO_PACOTE_FOTOS,
    versaoFormato: 1,
    vistoriaId: vistoria.vistoriaId,
    blocoAvaliado: vistoria.blocoAvaliado,
    enviadoPor: nome || '',
    geradoEm: new Date().toISOString(),
    fotos,
  };
}

/** Reconhece um pacote de fotos em um JSON já lido; `null` se não for um. */
export function lerPacoteFotos(json) {
  if (json?.formato !== FORMATO_PACOTE_FOTOS || typeof json.vistoriaId !== 'string' || typeof json.fotos !== 'object') {
    return null;
  }
  return json;
}

/**
 * Junta as fotos do pacote às respostas deste aparelho, sem repetir e sem mudar as respostas.
 * Itens que ainda não têm resposta neste aparelho ficam de fora.
 */
export function juntarFotos(dadosLocais = {}, pacote) {
  const dados = { ...dadosLocais };
  let adicionadas = 0;
  let semResposta = 0;
  for (const [id, lista] of Object.entries(pacote.fotos || {})) {
    const fotosValidas = (Array.isArray(lista) ? lista : []).filter(f => typeof f === 'string' && f.startsWith('data:image'));
    if (fotosValidas.length === 0) continue;
    if (!dados[id]) {
      semResposta += fotosValidas.length;
      continue;
    }
    const atuais = listarFotos(dados[id]);
    const novas = fotosValidas.filter(f => !atuais.includes(f));
    if (novas.length === 0) continue;
    dados[id] = { ...dados[id], ...camposFotos([...atuais, ...novas]) };
    adicionadas += novas.length;
  }
  return { dados, adicionadas, semResposta };
}
