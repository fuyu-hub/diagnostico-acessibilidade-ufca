// Imagens que a equipe enviou pelo painel (Escopo 10, etapa 3). As que vão dentro do app ficam em
// public/imagens; estas têm nome começando em "p-" e são baixadas e guardadas com a versão do checklist.

const imagens = new Map(); // nome -> endereço "data:", pronto para <img>

export const ehImagemPropria = nome => /^p-[\w-]+\.(svg|webp)$/.test(nome || '');
export const imagemPublicada = nome => imagens.get(nome) ?? null;

const TIPOS = { svg: 'image/svg+xml', webp: 'image/webp' };

/** Guarda na memória uma imagem em base64. Só entra em <img>, onde o SVG não executa nada. */
export function registrarImagem(nome, base64) {
  if (!ehImagemPropria(nome) || !/^[A-Za-z0-9+/]+=*$/.test(base64 || '')) return false;
  imagens.set(nome, `data:${TIPOS[nome.split('.').pop()]};base64,${base64}`);
  return true;
}
