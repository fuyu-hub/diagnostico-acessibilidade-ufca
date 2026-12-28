// Testes das regras do Firestore no emulador: npm run test:regras
// Usa um projeto de demonstração, sem tocar no projeto real.
import { readFileSync } from 'node:fs';
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { deleteDoc, writeBatch, doc, getDoc, getDocs, setDoc, updateDoc, collection, serverTimestamp } from 'firebase/firestore';
import { montarCopiaPesquisa } from '../src/dados/coleta.js';
import { montarProgresso } from '../src/dados/progresso.js';

let ambiente;
const CODIGO = 'codigo-secreto-do-grupo-123';

const banco = uid => (uid ? ambiente.authenticatedContext(uid) : ambiente.unauthenticatedContext()).firestore();
const comoAdmin = fn => ambiente.withSecurityRulesDisabled(ctx => fn(ctx.firestore()));

const copiaPesquisa = (uid, extra = {}) => ({
  uidAutor: uid, enviadaEm: serverTimestamp(), versaoTermo: '2.0',
  ficha: { cidade: 'Juazeiro do Norte', rede: 'Municipal' },
  respostas: { 1: 'conforme' },
  ...extra,
});

const copiaGrupo = (extra = {}) => ({ nome: 'Ana', autor: 'aparelho-ana', respostas: {}, ...extra });

beforeAll(async () => {
  ambiente = await initializeTestEnvironment({
    projectId: 'demo-rota',
    firestore: { rules: readFileSync(process.env.REGRAS || 'firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});

afterAll(() => ambiente.cleanup());

beforeEach(async () => {
  await ambiente.clearFirestore();
  await comoAdmin(async db => {
    await setDoc(doc(db, 'equipe/coordenacao'), {});
    await setDoc(doc(db, `grupos/${CODIGO}`), { criadoPor: 'ana', status: 'aberta', blocoAvaliado: 'Bloco A' });
    await setDoc(doc(db, `grupos/${CODIGO}/participantes/ana`), copiaGrupo());
  });
});

describe('coleta para pesquisa', () => {
  it('aparelho envia a própria cópia', () =>
    assertSucceeds(setDoc(doc(banco('ana'), 'coleta/v1'), copiaPesquisa('ana'))));

  it('a cópia montada pelo app passa nas regras', () =>
    assertSucceeds(setDoc(doc(banco('ana'), 'coleta/v2'), {
      ...montarCopiaPesquisa({
        versaoChecklist: '1.0', consentimento: { versaoTermo: '2.0' },
        instituicao: { cidade: 'Crato', rede: 'Municipal', nivelEnsino: ['Fundamental'], numAlunos: '300' },
        triagem: { nivelEnsino: 'fundamental', respostas: { 1001: true } },
        dadosVistoria: { 1: { resposta: 'conforme' }, 2: { resposta: 'nao_aplica' } },
      }),
      uidAutor: 'ana', enviadaEm: serverTimestamp(),
    })));

  it('sem login não envia', () =>
    assertFails(setDoc(doc(banco(null), 'coleta/v1'), copiaPesquisa('ana'))));

  it('não envia campo fora da lista, como fotos', () =>
    assertFails(setDoc(doc(banco('ana'), 'coleta/v1'), copiaPesquisa('ana', { fotos: ['x'] }))));

  it('termo 3.0 leva endereço e data, montados pelo app', () =>
    assertSucceeds(setDoc(doc(banco('ana'), 'coleta/v3'), {
      ...montarCopiaPesquisa({
        versaoChecklist: '1.0', consentimento: { aceito: true, versaoTermo: '3.0', dataAceite: '2026-12-23' },
        instituicao: { nome: 'Escola A', endereco: 'Rua A', bairro: 'Centro', data: '2026-12-23', cidade: 'Crato', avaliadores: ['Ana'] },
        dadosVistoria: { 1: { resposta: 'conforme' } },
      }),
      uidAutor: 'ana', enviadaEm: serverTimestamp(),
    })));

  it('bloco ou prédio só entra com o termo 3.1, montado pelo app', async () => {
    const copia = versaoTermo => ({
      ...montarCopiaPesquisa({
        versaoChecklist: '1.0', consentimento: { aceito: true, versaoTermo, dataAceite: '2026-12-24' },
        instituicao: { nome: 'Escola A', endereco: 'Rua A, 1', predio: 'Bloco A', data: '2026-12-24' }, dadosVistoria: {},
      }),
      uidAutor: 'ana', enviadaEm: serverTimestamp(),
    });
    await assertSucceeds(setDoc(doc(banco('ana'), 'coleta/v4'), copia('3.1')));
    await assertSucceeds(setDoc(doc(banco('ana'), 'coleta/v8'), copia('3.2')));
    await assertSucceeds(setDoc(doc(banco('ana'), 'coleta/v5'), copia('3.0')));
    await assertFails(setDoc(doc(banco('ana'), 'coleta/v6'), copiaPesquisa('ana', { versaoTermo: '3.0', ficha: { predio: 'Bloco A' } })));
    await assertFails(setDoc(doc(banco('ana'), 'coleta/v7'), copiaPesquisa('ana', { versaoTermo: '3.1', ficha: { predio: 'x'.repeat(61) } })));
  });

  it('nome da escola e de pessoas são recusados em qualquer termo', async () => {
    for (const versaoTermo of ['2.0', '3.0', '3.1', '3.2']) {
      for (const ficha of [{ nome: 'Escola A' }, { avaliadores: ['Ana'] }]) {
        await assertFails(setDoc(doc(banco('ana'), 'coleta/v1'), copiaPesquisa('ana', { versaoTermo, ficha })));
      }
    }
  });

  it('termo 2.0 não envia endereço na ficha', () =>
    assertFails(setDoc(doc(banco('ana'), 'coleta/v1'), copiaPesquisa('ana', { ficha: { endereco: 'Rua A' } }))));

  it('não envia em nome de outro aparelho', () =>
    assertFails(setDoc(doc(banco('ana'), 'coleta/v1'), copiaPesquisa('joao'))));

  it('não substitui o envio de outro aparelho', async () => {
    await setDoc(doc(banco('ana'), 'coleta/v1'), copiaPesquisa('ana'));
    await assertFails(setDoc(doc(banco('joao'), 'coleta/v1'), copiaPesquisa('joao')));
  });

  it('só a equipe lê', async () => {
    await setDoc(doc(banco('ana'), 'coleta/v1'), copiaPesquisa('ana'));
    await assertFails(getDoc(doc(banco('ana'), 'coleta/v1')));
    await assertSucceeds(getDoc(doc(banco('coordenacao'), 'coleta/v1')));
  });
});

describe('andamento', () => {
  const andamento = (uid, extra = {}) => ({
    ...montarProgresso({
      versaoChecklist: '1.0', consentimento: { aceito: true, versaoTermo: '3.2', dataAceite: '2026-12-28' },
      instituicao: { nome: 'Escola A', endereco: 'Rua A, 1', predio: 'Bloco A', cidade: 'Crato', avaliadores: ['Ana'] },
      dataCriacao: '2026-12-28T10:00:00.000Z', dataUltimaEdicao: '2026-12-28T11:00:00.000Z', dadosVistoria: {},
    }),
    uidAutor: uid, atualizadaEm: serverTimestamp(), ...extra,
  });
  const ref = uid => doc(banco(uid), 'progresso/p1');

  it('o aparelho envia, atualiza e apaga só o próprio', async () => {
    await assertFails(setDoc(ref(null), andamento('ana')));
    await assertFails(setDoc(ref('ana'), andamento('joao')));
    await assertSucceeds(setDoc(ref('ana'), andamento('ana')));
    await assertSucceeds(setDoc(ref('ana'), andamento('ana', { respondidos: 5 })));
    await assertFails(setDoc(ref('joao'), andamento('joao')));
    await assertFails(deleteDoc(ref('joao')));
    await assertSucceeds(deleteDoc(ref('ana')));
    await assertSucceeds(deleteDoc(ref('ana')));
  });

  it('recusa respostas, nomes, termo anterior e contagem impossível', async () => {
    for (const extra of [{ respostas: { 1: 'conforme' } }, { ficha: { nome: 'Escola A' } }, { versaoTermo: '3.1' }, { respondidos: 500 }]) {
      await assertFails(setDoc(ref('ana'), andamento('ana', extra)));
    }
  });

  it('só a equipe lê, e também exclui', async () => {
    await setDoc(ref('ana'), andamento('ana'));
    await assertFails(getDoc(ref('ana')));
    await assertSucceeds(getDocs(collection(banco('coordenacao'), 'progresso')));
    await assertSucceeds(deleteDoc(ref('coordenacao')));
  });
});

describe('painel', () => {
  it('só a equipe importa vistoria antiga, sem nomes e sem trocar uma que já existe', async () => {
    const antiga = (uid, extra = {}) => ({
      uidAutor: uid, enviadaEm: serverTimestamp(), versaoTermo: 'nenhum', versaoChecklist: '1.0', origem: 'importada',
      ficha: { endereco: 'Rua A, 1', predio: 'Bloco A', cidade: 'Crato', data: '2026-10-05' }, triagem: {}, respostas: { 1: 'conforme' }, resultado: {},
      ...extra,
    });
    await assertFails(setDoc(doc(banco('ana'), 'coleta/a1'), antiga('ana')));
    await assertSucceeds(setDoc(doc(banco('coordenacao'), 'coleta/a1'), antiga('coordenacao')));
    await assertFails(setDoc(doc(banco('coordenacao'), 'coleta/a1'), antiga('coordenacao')));
    await assertFails(setDoc(doc(banco('coordenacao'), 'coleta/a2'), antiga('coordenacao', { ficha: { nome: 'Escola A' } })));
    await assertFails(setDoc(doc(banco('coordenacao'), 'coleta/a3'), antiga('coordenacao', { fotos: [] })));
    await assertFails(setDoc(doc(banco('coordenacao'), 'coleta/a4'), antiga('coordenacao', { origem: 'app' })));
  });

  it('só a equipe lista e exclui a coleta; nem quem enviou exclui', async () => {
    await setDoc(doc(banco('ana'), 'coleta/v1'), copiaPesquisa('ana'));
    await assertFails(getDocs(collection(banco('ana'), 'coleta')));
    await assertFails(deleteDoc(doc(banco('ana'), 'coleta/v1')));
    await assertSucceeds(getDocs(collection(banco('coordenacao'), 'coleta')));
    await assertSucceeds(deleteDoc(doc(banco('coordenacao'), 'coleta/v1')));
  });

  it('ninguém se cadastra na equipe', () =>
    assertFails(setDoc(doc(banco('ana'), 'equipe/ana'), {})));
});

describe('checklist publicado', () => {
  const base = versao => ({ versao, formato: 1, resumo: 'Mudou a dica do item 3', publicadaEm: serverTimestamp() });
  const publicar = (quem, versao, extra = {}) => {
    const db = banco(quem);
    const lote = writeBatch(db);
    lote.set(doc(db, `checklist_versoes/${versao}`), { ...base(versao), conteudo: '{}', ...extra });
    lote.set(doc(db, 'checklist_publicado/atual'), { ...base(versao), historico: [{ versao, resumo: 'Mudou', publicadaEm: '2026-12-24T10:00:00.000Z' }] });
    return lote.commit();
  };

  it('a equipe publica, e qualquer pessoa lê, mesmo sem login', async () => {
    await assertSucceeds(publicar('coordenacao', '1.1'));
    await assertSucceeds(getDoc(doc(banco(null), 'checklist_publicado/atual')));
    await assertSucceeds(getDoc(doc(banco(null), 'checklist_versoes/1.1')));
    await assertFails(getDocs(collection(banco(null), 'checklist_versoes')));
    await assertSucceeds(getDocs(collection(banco('coordenacao'), 'checklist_versoes')));
  });

  it('quem não é da equipe não publica', () => assertFails(publicar('ana', '1.1')));

  it('versão publicada não muda nem some', async () => {
    await publicar('coordenacao', '1.1');
    const ref = doc(banco('coordenacao'), 'checklist_versoes/1.1');
    await assertFails(updateDoc(ref, { conteudo: '{"outro":1}' }));
    await assertFails(deleteDoc(ref));
    await assertFails(deleteDoc(doc(banco('coordenacao'), 'checklist_publicado/atual')));
    await assertSucceeds(publicar('coordenacao', '1.2'));
  });

  it('recusa versão inexistente, a 1.0, nome estranho e conteúdo grande demais', async () => {
    await assertFails(setDoc(doc(banco('coordenacao'), 'checklist_publicado/atual'), { ...base('9.9'), historico: [] }));
    await assertFails(publicar('coordenacao', '1.0'));
    await assertFails(publicar('coordenacao', 'nova'));
    await assertFails(publicar('coordenacao', '1.1', { conteudo: 'x'.repeat(900001) }));
  });
});

describe('edição do checklist', () => {
  const rascunho = (quem, revisao) => setDoc(doc(banco(quem), 'checklist_rascunho/atual'), { conteudo: '{}', base: '1.0', revisao, salvoEm: serverTimestamp() });
  const imagem = (quem, nome, dados = 'QUJD') => setDoc(doc(banco(quem), `checklist_imagens/${nome}`), { dados, criadaEm: serverTimestamp() });

  it('só a equipe lê e grava o rascunho', async () => {
    await assertFails(rascunho('ana', 1));
    await assertSucceeds(rascunho('coordenacao', 1));
    await assertFails(getDoc(doc(banco('ana'), 'checklist_rascunho/atual')));
    await assertFails(getDoc(doc(banco(null), 'checklist_rascunho/atual')));
    await assertSucceeds(deleteDoc(doc(banco('coordenacao'), 'checklist_rascunho/atual')));
  });

  it('o rascunho aceita o registro das edições, com limite de tamanho', async () => {
    const com = (revisao, edicoes, extra = {}) => setDoc(doc(banco('coordenacao'), 'checklist_rascunho/atual'), { conteudo: '{}', edicoes, base: '1.0', revisao, salvoEm: serverTimestamp(), ...extra });
    await assertSucceeds(com(1, '[]'));
    await assertFails(com(2, 'x'.repeat(140001)));
    await assertFails(com(2, [{ quando: 'x' }]));
    await assertFails(com(2, '[]', { outro: 1 }));
    await assertSucceeds(com(2, 'x'.repeat(140000)));
  });

  it('o rascunho só avança uma revisão por vez', async () => {
    await assertFails(rascunho('coordenacao', 5));
    await rascunho('coordenacao', 1);
    await assertSucceeds(rascunho('coordenacao', 2));
    await assertFails(rascunho('coordenacao', 2));
  });

  it('imagem: equipe envia, todos leem, ninguém troca', async () => {
    await assertFails(imagem('ana', 'p-a1.webp'));
    await assertSucceeds(imagem('coordenacao', 'p-a1.webp'));
    await assertSucceeds(getDoc(doc(banco(null), 'checklist_imagens/p-a1.webp')));
    await assertFails(getDocs(collection(banco(null), 'checklist_imagens')));
    await assertSucceeds(getDocs(collection(banco('coordenacao'), 'checklist_imagens')));
    await assertFails(imagem('coordenacao', 'p-a1.webp', 'REVG'));
    await assertFails(imagem('coordenacao', 'rota_acessivel.svg'));
    await assertFails(imagem('coordenacao', 'p-b2.webp', 'x'.repeat(420001)));
  });
});

describe('backup', () => {
  it('só a equipe vê a data, e ninguém a grava pelo app', async () => {
    await assertSucceeds(getDoc(doc(banco('coordenacao'), 'sistema/backup')));
    await assertFails(getDoc(doc(banco('ana'), 'sistema/backup')));
    await assertFails(setDoc(doc(banco('coordenacao'), 'sistema/backup'), {}));
  });
});

describe('grupos', () => {
  it('cria um grupo com código longo', () =>
    assertSucceeds(setDoc(doc(banco('ana'), 'grupos/outro-codigo-longo-0123456'), {
      criadoPor: 'ana', status: 'aberta', blocoAvaliado: 'Bloco B',
    })));

  it('não cria com código curto', () =>
    assertFails(setDoc(doc(banco('ana'), 'grupos/curto'), { criadoPor: 'ana', status: 'aberta', blocoAvaliado: 'B' })));

  it('quem sabe o código abre o grupo, mas ninguém lista grupos', async () => {
    await assertSucceeds(getDoc(doc(banco('joao'), `grupos/${CODIGO}`)));
    await assertFails(getDocs(collection(banco('joao'), 'grupos')));
  });

  it('só quem criou conclui o grupo', async () => {
    await assertFails(updateDoc(doc(banco('joao'), `grupos/${CODIGO}`), { status: 'concluida' }));
    await assertSucceeds(updateDoc(doc(banco('ana'), `grupos/${CODIGO}`), { status: 'concluida' }));
  });
});

describe('participantes', () => {
  const copia = (quem, uid) => doc(banco(quem), `grupos/${CODIGO}/participantes/${uid}`);

  it('entra no grupo gravando a própria cópia', () =>
    assertSucceeds(setDoc(copia('joao', 'joao'), copiaGrupo({ nome: 'João' }))));

  it('a cópia pode levar a contagem de fotos, mas nada além dos campos previstos', async () => {
    await assertSucceeds(setDoc(copia('joao', 'joao'), copiaGrupo({ nome: 'João', fotos: { 1: 2 } })));
    await assertFails(setDoc(copia('joao', 'joao'), copiaGrupo({ nome: 'João', imagens: ['x'] })));
  });

  it('não grava a cópia de outra pessoa', () =>
    assertFails(setDoc(copia('joao', 'ana'), copiaGrupo())));

  it('quem não entrou não lê as cópias', () =>
    assertFails(getDocs(collection(banco('joao'), `grupos/${CODIGO}/participantes`))));

  it('participante lê as cópias do grupo', () =>
    assertSucceeds(getDocs(collection(banco('ana'), `grupos/${CODIGO}/participantes`))));

  it('sair marca a própria cópia, com o grupo aberto ou fechado, e mais nada', async () => {
    await assertSucceeds(updateDoc(copia('ana', 'ana'), { saiuEm: serverTimestamp() }));
    await updateDoc(doc(banco('ana'), `grupos/${CODIGO}`), { status: 'concluida' });
    await assertSucceeds(updateDoc(copia('ana', 'ana'), { saiuEm: serverTimestamp() }));
    await assertFails(updateDoc(copia('ana', 'ana'), { saiuEm: serverTimestamp(), respostas: { 1: {} } }));
    await assertFails(updateDoc(copia('joao', 'ana'), { saiuEm: serverTimestamp() }));
  });

  it('com o grupo concluído, ninguém grava', async () => {
    await updateDoc(doc(banco('ana'), `grupos/${CODIGO}`), { status: 'concluida' });
    await assertFails(setDoc(copia('ana', 'ana'), copiaGrupo({ respostas: { 1: {} } })));
  });
});
