// Tema e tamanho do texto do painel, guardados neste navegador. O index.html aplica antes de a tela aparecer.
import { useSyncExternalStore } from 'react';

const CHAVE = 'painel-aparencia';
export const PADRAO = { tema: 'auto', texto: 100 };
export const TEXTOS = [[100, 'Normal'], [112, 'Grande'], [125, 'Maior']];

const escuro = window.matchMedia('(prefers-color-scheme: dark)');
const ouvintes = new Set();

function ler() {
  try {
    const { tema, texto } = JSON.parse(localStorage.getItem(CHAVE)) ?? {};
    return { tema: ['claro', 'escuro'].includes(tema) ? tema : 'auto', texto: TEXTOS.some(([t]) => t === texto) ? texto : 100 };
  } catch {
    return PADRAO;
  }
}

const comEfeito = a => ({ ...a, emUso: a.tema === 'auto' ? (escuro.matches ? 'escuro' : 'claro') : a.tema });
let atual = comEfeito(ler());

function aplicar(nova) {
  atual = comEfeito(nova);
  document.documentElement.dataset.tema = atual.emUso;
  document.documentElement.style.fontSize = `${atual.texto}%`;
  ouvintes.forEach(f => f());
}

export function mudarAparencia(campos) {
  const nova = { tema: atual.tema, texto: atual.texto, ...campos };
  try { localStorage.setItem(CHAVE, JSON.stringify(nova)); } catch { /* navegação privada: vale só até fechar */ }
  aplicar(nova);
}

escuro.addEventListener('change', () => aplicar(atual));
aplicar(atual);

export const useAparencia = () => useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => atual);
