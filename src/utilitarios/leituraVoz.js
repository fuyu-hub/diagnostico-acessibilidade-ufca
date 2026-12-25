import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { definirPreferencia, obterPreferencias, VELOCIDADES_VOZ } from './preferencias.js';

// Leitura em voz alta com a voz do próprio aparelho (Web Speech API), sem internet na maioria dos celulares.
// Complementa o leitor de tela (TalkBack, VoiceOver); não o substitui.

export const vozSuportada = () =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const ehBrasil = v => /pt[-_]BR/i.test(v.lang);

/** Vozes em português do aparelho, as do Brasil primeiro. */
export function vozesPortugues() {
  if (!vozSuportada()) return [];
  const vozes = window.speechSynthesis.getVoices().filter(v => /^pt/i.test(v.lang));
  return [...vozes.filter(ehBrasil), ...vozes.filter(v => !ehBrasil(v))];
}

/** A voz escolhida nos Ajustes, se ainda existir no aparelho; senão, a primeira em português. */
export function vozPortugues(escolhida = obterPreferencias().vozLeitura) {
  const vozes = vozesPortugues();
  return vozes.find(v => v.voiceURI === escolhida) || vozes[0] || null;
}

/** Opções para escolher: nome curto, país quando não é o Brasil, e aviso de quem depende de internet. */
export function opcoesDeVoz(vozes) {
  const nomes = vozes.map(v => {
    const nome = v.name.replace(/^(Microsoft|Google) /, '').replace(/ Online \(Natural\)/, '').replace(/ - .*$/, '');
    return nome.charAt(0).toUpperCase() + nome.slice(1) + (ehBrasil(v) ? '' : ' (Portugal)');
  });
  return vozes.map((v, i) => {
    const iguais = nomes.filter(n => n === nomes[i]).length;
    const numero = iguais > 1 ? ` ${nomes.slice(0, i + 1).filter(n => n === nomes[i]).length}` : '';
    return { valor: v.voiceURI, rotulo: `${nomes[i]}${numero}${v.localService === false ? ', usa internet' : ''}` };
  });
}

/** Lista de vozes, atualizada quando o aparelho termina de carregá-las. */
export function useVozes() {
  const [vozes, setVozes] = useState(vozesPortugues);
  useEffect(() => {
    if (!vozSuportada()) return undefined;
    const atualizar = () => setVozes(vozesPortugues());
    window.speechSynthesis.addEventListener?.('voiceschanged', atualizar);
    // Em alguns navegadores a lista já chegou e o evento não se repete
    const t = setTimeout(atualizar, 300);
    return () => {
      clearTimeout(t);
      window.speechSynthesis.removeEventListener?.('voiceschanged', atualizar);
    };
  }, []);
  return useMemo(() => opcoesDeVoz(vozes), [vozes]);
}

/** Divide em frases: pausar ou mudar a velocidade não volta ao começo, e textos longos não são cortados. */
export const emFrases = texto => String(texto)
  .replace(/([.!?])\s+(?=[A-ZÀ-Ú])/g, '$1\n')
  .split('\n').map(f => f.trim()).filter(Boolean);

/** Tira o marcador "[Visual]" do início do texto de "como averiguar" e o torna falável. */
export function textoFalavel(texto) {
  return String(texto || '')
    .replace(/^\[([^\]]+)\]\s*/, (_, metodo) => `Método: ${metodo}. `)
    .replace(/NBR 9050:2020/g, 'NBR 9050 de 2020');
}

/**
 * Lê uma sequência de trechos ({ chave, rotulo, texto }), um de cada vez, informando o trecho atual
 * para a tela destacá-lo. Pausar cancela a fala e retomar relê a frase: a pausa nativa dos
 * navegadores é instável.
 */
export function useLeituraVoz() {
  const [estado, setEstado] = useState({ ativo: false, pausado: false, indice: 0, trechos: [] });
  const ref = useRef(estado);
  const falaAtual = useRef(null);
  const frase = useRef(0); // frase do trecho atual
  const falarRef = useRef(null);

  useEffect(() => {
    ref.current = estado;
  }, [estado]);

  const cancelarFala = () => {
    if (falaAtual.current) falaAtual.current.cancelada = true;
    falaAtual.current = null;
    if (vozSuportada()) window.speechSynthesis.cancel();
  };

  const falar = useCallback((trechos, indice, qualFrase = 0, reserva = null) => {
    const trecho = trechos[indice];
    if (!trecho) {
      ref.current = { ativo: false, pausado: false, indice: 0, trechos: [] };
      setEstado(ref.current);
      return;
    }
    const frases = emFrases(trecho.texto);
    const fala = new SpeechSynthesisUtterance(frases[qualFrase] ?? trecho.texto);
    const voz = reserva || vozPortugues();
    fala.lang = voz?.lang || 'pt-BR';
    if (voz) fala.voice = voz;
    fala.rate = obterPreferencias().velocidadeVoz;
    fala.onend = () => {
      if (fala.cancelada || !ref.current.ativo || ref.current.pausado) return;
      if (qualFrase + 1 < frases.length) falarRef.current(trechos, indice, qualFrase + 1, reserva);
      else falarRef.current(trechos, indice + 1, 0, reserva);
    };
    fala.onerror = () => {
      if (fala.cancelada) return;
      // Voz que depende de internet, sem internet: continua com uma do próprio aparelho
      const local = !reserva && voz?.localService === false && vozesPortugues().find(v => v.localService);
      if (local) falarRef.current(trechos, indice, qualFrase, local);
      else setEstado({ ativo: false, pausado: false, indice: 0, trechos: [] });
    };
    falaAtual.current = fala;
    frase.current = qualFrase;
    ref.current = { ativo: true, pausado: false, indice, trechos };
    setEstado(ref.current);
    window.speechSynthesis.speak(fala);
  }, []);

  useEffect(() => {
    falarRef.current = falar;
  }, [falar]);

  const iniciar = useCallback((trechos) => {
    if (!vozSuportada()) return false;
    cancelarFala();
    const validos = trechos.filter(t => t && t.texto);
    if (!validos.length) return false;
    falar(validos, 0);
    return true;
  }, [falar]);

  const parar = useCallback(() => {
    cancelarFala();
    ref.current = { ativo: false, pausado: false, indice: 0, trechos: [] };
    setEstado(ref.current);
  }, []);

  const pausar = useCallback(() => {
    cancelarFala();
    ref.current = { ...ref.current, pausado: true };
    setEstado(ref.current);
  }, []);

  const retomar = useCallback(() => {
    const { trechos, indice } = ref.current;
    falar(trechos, indice, frase.current);
  }, [falar]);

  /** Vai para o trecho seguinte (1) ou o anterior (-1), mesmo pausado. */
  const pular = useCallback(passo => {
    const { ativo, trechos, indice } = ref.current;
    if (!ativo || indice + passo >= trechos.length) return;
    cancelarFala();
    falar(trechos, Math.max(0, indice + passo));
  }, [falar]);

  /** Relê a frase atual com a voz e a velocidade que acabaram de ser escolhidas. */
  const reler = useCallback(() => {
    const { ativo, pausado, trechos, indice } = ref.current;
    if (!ativo || pausado) return;
    cancelarFala();
    falar(trechos, indice, frase.current);
  }, [falar]);

  /** Passa para a próxima velocidade e relê a frase atual. */
  const alternarVelocidade = useCallback(() => {
    const valores = VELOCIDADES_VOZ.map(v => v.valor);
    const atual = obterPreferencias().velocidadeVoz;
    const proxima = valores[(valores.indexOf(atual) + 1) % valores.length];
    definirPreferencia('velocidadeVoz', proxima);
    reler();
    return proxima;
  }, [reler]);

  // Para a leitura ao sair da tela
  useEffect(() => () => cancelarFala(), []);

  // Algumas plataformas só listam as vozes depois de um evento
  useEffect(() => {
    if (vozSuportada()) window.speechSynthesis.getVoices();
  }, []);

  return {
    ...estado,
    trechoAtual: estado.ativo ? estado.trechos[estado.indice] : null,
    suportada: vozSuportada(),
    iniciar,
    parar,
    pausar,
    retomar,
    pular,
    reler,
    alternarVelocidade,
  };
}
