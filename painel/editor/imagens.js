// Imagens do checklist no painel: as que vão dentro do app e as enviadas pela equipe.
import { useEffect, useState } from 'react';
import DESCRICOES from '../../src/dados/imagens.json';
import { ehImagemPropria, imagemPublicada, registrarImagem } from '../../src/dados/imagensPublicadas';
import { enviarImagem, lerImagem } from '../nuvem';

const DO_APP = Object.fromEntries(Object.entries(
  import.meta.glob('../../public/imagens/*.svg', { query: '?url', import: 'default', eager: true }),
).map(([caminho, url]) => [caminho.split('/').pop(), url]));

export const IMAGENS_DO_APP = Object.keys(DO_APP).sort();
export const descricaoPadrao = nome => DESCRICOES[nome] || '';

/** Endereço para mostrar a imagem; as da equipe são lidas do servidor na primeira vez. */
export function useImagem(nome) {
  const [, setCarregadas] = useState(0);
  useEffect(() => {
    if (!ehImagemPropria(nome) || imagemPublicada(nome)) return undefined;
    let ativo = true;
    lerImagem(nome).then(dados => { if (registrarImagem(nome, dados) && ativo) setCarregadas(n => n + 1); }).catch(() => {});
    return () => { ativo = false; };
  }, [nome]);
  return nome ? DO_APP[nome] ?? imagemPublicada(nome) : null;
}

const LIMITE = 300 * 1024;
const LARGURA = 1376; // a das ilustrações do app

const emBase64 = blob => new Promise((resolver, falhar) => {
  const leitor = new FileReader();
  leitor.onload = () => resolver(String(leitor.result).split(',')[1] || '');
  leitor.onerror = falhar;
  leitor.readAsDataURL(blob);
});

async function reduzir(arquivo) {
  const bitmap = await createImageBitmap(arquivo).catch(() => { throw new Error('Não foi possível abrir este arquivo como imagem.'); });
  const escala = Math.min(1, LARGURA / bitmap.width);
  const tela = document.createElement('canvas');
  tela.width = Math.round(bitmap.width * escala);
  tela.height = Math.round(bitmap.height * escala);
  tela.getContext('2d').drawImage(bitmap, 0, 0, tela.width, tela.height);
  for (const qualidade of [0.88, 0.75, 0.6, 0.45]) {
    const blob = await new Promise(r => { tela.toBlob(r, 'image/webp', qualidade); });
    if (blob?.type === 'image/webp' && blob.size <= LIMITE) return blob;
  }
  throw new Error('A imagem continua grande demais depois de reduzida. Use uma mais simples.');
}

/** Envia um arquivo SVG, PNG, JPG ou WebP e devolve o nome para usar na pergunta. */
export async function enviarArquivo(arquivo) {
  const svg = arquivo.type === 'image/svg+xml';
  if (!svg && !['image/png', 'image/jpeg', 'image/webp'].includes(arquivo.type)) throw new Error('Use uma imagem SVG, PNG, JPG ou WebP.');
  if (svg && arquivo.size > LIMITE) throw new Error('O SVG passa de 300 KB. Simplifique o desenho ou envie em PNG.');
  const dados = await emBase64(svg ? arquivo : await reduzir(arquivo));
  const nome = await enviarImagem(svg ? 'svg' : 'webp', dados);
  registrarImagem(nome, dados);
  return nome;
}
