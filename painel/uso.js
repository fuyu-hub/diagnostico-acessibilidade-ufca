import { createContext, useContext, useSyncExternalStore } from 'react';

const estreita = window.matchMedia('(max-width: 820px)');
export const useCelular = () => useSyncExternalStore(
  f => { estreita.addEventListener('change', f); return () => estreita.removeEventListener('change', f); },
  () => estreita.matches,
);

/** `perguntar({ titulo, texto, campo, valor, confirmar, perigo })` → o texto digitado, `true`, ou `null` se cancelou. */
export const ContextoPergunta = createContext(null);
export const usePerguntar = () => useContext(ContextoPergunta);

/** Abre a janela de tema, tamanho do texto e saída, a partir de qualquer tela. */
export const ContextoAparencia = createContext(() => {});
export const useAbrirAparencia = () => useContext(ContextoAparencia);
