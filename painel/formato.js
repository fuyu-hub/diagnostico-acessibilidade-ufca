import { calcularIndiceItens } from '../src/dados/classificacao.js';

// Qualquer aparelho pode enviar para a coleta: o que vem dela é tratado como texto, nunca como certo
export const texto = v => (['string', 'number'].includes(typeof v) ? String(v) : Array.isArray(v) ? v.map(texto).join(', ') : '');

/** AAAA-MM-DD ou ISO com hora → DD/MM/AAAA, no fuso de quem vê. */
export function dataBr(valor) {
  const v = texto(valor);
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v.split('-').reverse().join('/');
  const data = new Date(v);
  return v && !Number.isNaN(data.getTime()) ? data.toLocaleDateString('pt-BR') : '';
}

export const localDe = r => [texto(r.ficha?.endereco) || 'Endereço não informado', texto(r.ficha?.predio)].filter(Boolean).join(' · ');

/** Quanto de uma vistoria em andamento já foi respondido. */
export function parteDe(r) {
  const total = Number(r.total) || 0;
  const feitos = Math.min(Number(r.respondidos) || 0, total);
  return { feitos, total, pct: total ? Math.round((feitos / total) * 100) : 0 };
}

export const normalizar = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const hoje = () => new Date().toLocaleDateString('sv-SE');

export function filtrar(registros, busca) {
  const alvo = normalizar(busca.trim());
  return registros.filter(r => normalizar(
    [r.ficha?.endereco, r.ficha?.predio, r.ficha?.bairro, r.ficha?.cidade, r.ficha?.rede, r.id].map(texto).join(' '),
  ).includes(alvo));
}

export function indiceDe(itens, respostas) {
  const lista = Object.fromEntries(Object.entries(respostas || {}).map(([id, r]) => [id, { valor: texto(r).replace('_', '-') }]));
  return calcularIndiceItens(itens, lista);
}

export function baixar(nome, conteudo, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "Hoje, às 14:32", "Ontem, às 9:10" ou "10/12/2026, às 16:40". */
export function quandoBr(iso) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '';
  return `${diaBr(d)}, às ${horaBr(d)}`;
}
export const horaBr = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export function diaBr(d) {
  const dia = x => new Date(x).toLocaleDateString('sv-SE');
  const ontem = new Date();
  ontem.setDate(ontem.getDate() - 1);
  if (dia(d) === hoje()) return 'Hoje';
  return dia(d) === dia(ontem) ? 'Ontem' : new Date(d).toLocaleDateString('pt-BR');
}
