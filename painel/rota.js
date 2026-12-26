// Endereço de cada tela (#/vistorias/abc): o "voltar" do navegador e do celular funciona, e a posição da lista é lembrada.
import { useSyncExternalStore } from 'react';

window.history.scrollRestoration = 'manual';
const enderecoDe = partes => `#/${partes.map(p => encodeURIComponent(p)).join('/')}`;
const agora = () => window.location.hash || '#/analise';

const trilha = [];
const posicoes = new Map();
let chegada = 'inicio'; // inicio | ida | volta
let indo = false;

const ouvintes = new Set();
window.addEventListener('hashchange', () => {
  if (indo) {
    chegada = 'ida';
  } else {
    chegada = trilha.at(-1) === agora() ? 'volta' : 'ida';
    if (chegada === 'volta') trilha.pop();
  }
  indo = false;
  ouvintes.forEach(f => f());
});

export function ir(...partes) {
  const destino = enderecoDe(partes);
  if (destino === agora()) return;
  posicoes.set(agora(), window.scrollY);
  trilha.push(agora());
  indo = true;
  window.location.hash = destino;
}

/** Troca de tela sem deixar rastro: para uma etapa que não deve voltar com o botão do navegador. */
export function trocar(...partes) {
  const destino = enderecoDe(partes);
  if (destino === agora()) return;
  window.history.replaceState(null, '', destino);
  chegada = 'ida';
  ouvintes.forEach(f => f());
}

export function voltar(...partes) {
  if (trilha.at(-1) === enderecoDe(partes)) window.history.back();
  else ir(...partes);
}

export const comoChegou = () => ({ chegada, posicao: posicoes.get(agora()) ?? 0 });
export const useEndereco = () => useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f); }, agora);

export function partesDe(endereco) {
  try {
    return endereco.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  } catch {
    return ['analise'];
  }
}

/** Partes da tela de onde se veio, ou `null` se foi a primeira. */
export const deOnde = () => (trilha.length ? partesDe(trilha.at(-1)) : null);
