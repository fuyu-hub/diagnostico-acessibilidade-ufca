// Ciência do envio de vistorias concluídas à pesquisa (Escopo 09, Etapa 2).
// O envio é obrigatório: não há opção de recusar ou desligar. Só um clique em
// "Li e concordo" registra a ciência, e o app só segue depois dela.
// Cada vistoria nova guarda a ciência vigente; vistorias criadas antes do aviso,
// quando o app dizia que os dados ficavam só no aparelho, nunca são enviadas.

// 2.0: cópia sem endereço. 3.0: inclui endereço, bairro, datas e horários. 3.1: inclui o bloco ou
// prédio. 3.2: inclui o andamento da vistoria ainda não concluída. O nome da escola e os de pessoas nunca vão.
export const VERSAO_TERMO = '3.2';
const TERMOS_COM_ENVIO = ['2.0', '3.0', '3.1', '3.2'];
const CHAVE = 'ufca:consentimento:v2';

/** Ciência registrada neste aparelho para o termo atual, ou `null`. */
export function lerConsentimento() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE));
    if (salvo?.aceito === true && salvo.versaoTermo === VERSAO_TERMO) return salvo;
  } catch {
    // Sem armazenamento ou valor corrompido: tratado como sem ciência
  }
  return null;
}

/** Registra a ciência, com a data e a versão do termo. */
export function registrarConsentimento(agora = new Date().toISOString()) {
  const decisao = { aceito: true, versaoTermo: VERSAO_TERMO, data: agora };
  try {
    localStorage.setItem(CHAVE, JSON.stringify(decisao));
  } catch (err) {
    console.warn('Não foi possível registrar a ciência do termo:', err);
  }
  return decisao;
}

/** Campo `consentimento` de uma vistoria criada agora. */
export function consentimentoParaNovaVistoria(decisao = lerConsentimento()) {
  return decisao
    ? { aceito: true, versaoTermo: decisao.versaoTermo, dataAceite: decisao.data }
    : { aceito: false, versaoTermo: VERSAO_TERMO, dataAceite: null };
}

/** A vistoria foi criada depois da ciência de um termo que prevê o envio. */
export function podeEnviarParaPesquisa(vistoria) {
  const c = vistoria?.consentimento;
  return Boolean(c?.aceito === true && c.dataAceite && TERMOS_COM_ENVIO.includes(c.versaoTermo));
}

/** O endereço só vai a partir do termo 3.0; o 2.0 prometia não enviá-lo. */
export function podeEnviarLocal(vistoria) {
  return podeEnviarParaPesquisa(vistoria) && ['3.0', '3.1', '3.2'].includes(vistoria.consentimento.versaoTermo);
}

/** O bloco ou prédio só vai a partir do termo 3.1, o primeiro que o menciona. */
export function podeEnviarPredio(vistoria) {
  return podeEnviarParaPesquisa(vistoria) && ['3.1', '3.2'].includes(vistoria.consentimento.versaoTermo);
}

/** O andamento só vai a partir do termo 3.2; os anteriores previam envio apenas na conclusão. */
export function podeEnviarProgresso(vistoria) {
  return podeEnviarParaPesquisa(vistoria) && vistoria.consentimento.versaoTermo === '3.2';
}
