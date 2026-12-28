// Andamento das vistorias ainda não concluídas, para a equipe saber quem começou e parou.
//
// Vai para `progresso/{vistoriaId}`, separado da coleta: só o local, as datas e quantos itens
// foram respondidos, nunca as respostas. Some do servidor quando a vistoria é concluída e
// recebida, ou excluída do aparelho. Só vale a partir do termo 3.2, o primeiro que o prevê.

import { checklistDaVistoria, temChecklist } from './checklist.js';
import { enviaPorEsteAparelho, lerEnvios } from './coleta.js';
import { podeEnviarProgresso } from './consentimento.js';

const CHAVE = 'ufca:progresso:enviados:v1';
const INTERVALO = 2 * 60 * 1000; // no máximo um envio a cada 2 minutos por vistoria
const ESPERA_APOS_RECUSA = 60 * 60 * 1000;
const LIMITES = { endereco: 300, predio: 60, bairro: 300, cidade: 300 };

export function montarProgresso(vistoria) {
  const ficha = {};
  for (const [campo, max] of Object.entries(LIMITES)) {
    const valor = String(vistoria.instituicao?.[campo] ?? '').trim();
    if (valor) ficha[campo] = valor.slice(0, max);
  }
  const { ITENS_TECNICOS } = checklistDaVistoria(vistoria);
  return {
    versaoTermo: vistoria.consentimento.versaoTermo,
    ficha,
    iniciadaEm: vistoria.dataCriacao,
    editadaEm: vistoria.dataUltimaEdicao,
    respondidos: ITENS_TECNICOS.filter(i => vistoria.dadosVistoria?.[i.id]?.resposta).length,
    total: ITENS_TECNICOS.length,
  };
}

function lerRegistro() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE)) || {};
  } catch {
    return {};
  }
}

function anotar(id, dados) {
  const registro = lerRegistro();
  if (dados) registro[id] = dados;
  else delete registro[id];
  try {
    localStorage.setItem(CHAVE, JSON.stringify(registro));
  } catch (err) {
    console.warn('Não foi possível registrar o envio do andamento:', err);
  }
}

const emAberto = v => ['rascunho', 'em_andamento'].includes(v.status)
  && enviaPorEsteAparelho(v) && podeEnviarProgresso(v) && temChecklist(v);

const emCurso = new Set();

/**
 * Envia o andamento que mudou e apaga o das vistorias concluídas ou excluídas do aparelho.
 * @param {object[]} vistorias - todas as do aparelho: as que faltarem são tratadas como excluídas
 * @param {Function} conectar - `conectarNuvem` de nuvem.js (injetável nos testes)
 */
export async function sincronizarProgresso(vistorias, conectar, agora = Date.now()) {
  const registro = lerRegistro();
  const envios = lerEnvios();
  const porId = new Map(vistorias.map(v => [v.vistoriaId, v]));

  const enviar = vistorias.filter(v => {
    const r = registro[v.vistoriaId];
    if (!emAberto(v) || emCurso.has(v.vistoriaId)) return false;
    if (!r) return true;
    return r.recusado
      ? agora - r.em > ESPERA_APOS_RECUSA
      : r.edicao !== v.dataUltimaEdicao && agora - r.em >= INTERVALO;
  });
  const apagar = Object.keys(registro).filter(id => {
    if (emCurso.has(id)) return false;
    const v = porId.get(id);
    return !v || (v.status === 'concluida' && envios[id] && !envios[id].recusada);
  });
  if (!enviar.length && !apagar.length) return;

  const { db, uid, fs } = await conectar();
  const fazer = async (id, acao) => {
    if (emCurso.has(id)) return;
    emCurso.add(id);
    try {
      await acao(fs.doc(db, 'progresso', id));
    } catch (err) {
      console.warn('Andamento não enviado:', id, err);
    } finally {
      emCurso.delete(id);
    }
  };

  await Promise.all([
    ...enviar.map(v => fazer(v.vistoriaId, async ref => {
      try {
        await fs.setDoc(ref, { ...montarProgresso(v), uidAutor: uid, atualizadaEm: fs.serverTimestamp() });
        anotar(v.vistoriaId, { edicao: v.dataUltimaEdicao, em: agora });
      } catch (err) {
        if (err?.code !== 'permission-denied') throw err;
        anotar(v.vistoriaId, { recusado: true, em: agora });
      }
    })),
    ...apagar.map(id => fazer(id, async ref => {
      await fs.deleteDoc(ref);
      anotar(id, null);
    })),
  ]);
}
