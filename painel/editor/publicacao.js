import { registrarChecklist } from '../../src/dados/checklist';
import { proximaVersao, temImagemPropria } from '../edicao';
import { Conflito, publicarVersao } from '../nuvem';

/** Publica e devolve o número novo. Usada também para voltar a uma versão antiga. */
export async function publicarConteudo({ conteudo, resumo, carga, apagarRascunho }) {
  const versao = proximaVersao(carga.versoes.map(v => v.versao));
  await publicarVersao({ versao, formato: temImagemPropria(conteudo) ? 2 : 1, conteudo, resumo: resumo.trim(), esperada: carga.atual, apagarRascunho });
  registrarChecklist(conteudo, versao);
  return versao;
}

export const mensagemDeFalha = err => (err instanceof Conflito
  ? 'Outra pessoa publicou enquanto você revisava. Recarregue a página para comparar de novo.'
  : 'Não foi possível publicar. Nada mudou nos apps. Verifique a internet e tente de novo.');
