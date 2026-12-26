// Uma mudança do checklist, com o "como era" e o "como ficou" lado a lado.
import { useMemo } from 'react';
import { IconArchive, IconArrowsSort, IconFolder, IconPencil, IconPlus } from '@tabler/icons-react';
import { CAMPOS, nomeDaSecao, triagensDe } from '../edicao';
import { TIPOS, compararTexto, tituloDaMudanca } from '../historico';
import { quandoBr } from '../formato';
import { Selo } from '../pecas';
import { descricaoPadrao, useImagem } from './imagens';

const VISUAL = {
  alterada: ['azul', IconPencil], criada: ['verde', IconPlus], restaurada: ['verde', IconPlus],
  retirada: ['verm', IconArchive], secao: ['cin', IconFolder], ordem: ['cin', IconArrowsSort],
};
const NOMES = { ...TIPOS, restaurada: 'Restaurada', secao: 'Seção' };

export function SeloMudanca({ tipo, acao }) {
  const [tom, icone] = VISUAL[tipo] ?? VISUAL.alterada;
  return <Selo tom={tom} icone={icone}>{acao === 'grupo' ? 'Grupo' : NOMES[tipo]}</Selo>;
}

const secaoDe = (c, id) => nomeDaSecao(c.secoes.find(s => s.id === id));

function valorEmTexto(campo, item, conteudo) {
  if (campo === 'dependeDe') return triagensDe(item).map(id => conteudo.itens.find(i => i.id === id)?.pergunta ?? `Triagem ${id}`).join('\n') || 'Nenhuma: aparece sempre';
  if (campo === 'secaoId') return secaoDe(conteudo, item.secaoId);
  if (campo === 'descricaoImagem') return item.descricaoImagem ?? descricaoPadrao(item.imagem);
  return item[campo] ?? '';
}

const Trechos = ({ partes, Marca }) => (partes.length ? partes.map((p, i) => (p.mudou ? <Marca key={i}>{p.texto}</Marca> : <span key={i}>{p.texto}</span>)) : <em className="apoio">Vazio</em>);

function Lados({ titulo, era, ficou, base }) {
  return (
    <section className="par">
      <h3>{titulo}</h3>
      <div>
        <div className="lado"><small>Como era, na versão {base}</small><div>{era}</div></div>
        <div className="lado"><small>Como ficou</small><div>{ficou}</div></div>
      </div>
    </section>
  );
}

function ParTexto({ titulo, antes, depois, base }) {
  const d = useMemo(() => compararTexto(antes, depois), [antes, depois]);
  return <Lados titulo={titulo} base={base} era={<Trechos partes={d.antes} Marca="del" />} ficou={<Trechos partes={d.depois} Marca="ins" />} />;
}

function Imagem({ item }) {
  const src = useImagem(item.imagem);
  if (!item.imagem) return <em className="apoio">Sem imagem</em>;
  return src ? <img src={src} alt={item.descricaoImagem || descricaoPadrao(item.imagem) || 'Imagem da pergunta'} /> : <em className="apoio">Carregando a imagem…</em>;
}

function ParOrdem({ m, depois, base }) {
  const nome = v => (m.acao === 'grupos' ? v : m.acao === 'secoes' ? secaoDe(depois, v) : depois.itens.find(i => i.id === v)?.pergunta || 'Sem texto');
  const listar = (lista, outra, Marca) => <ol>{lista.map((v, i) => <li key={v}>{outra[i] === v ? nome(v) : <Marca>{nome(v)}</Marca>}</li>)}</ol>;
  return <Lados titulo={m.acao === 'itens' ? 'Ordem das perguntas' : m.acao === 'grupos' ? 'Ordem dos grupos' : 'Ordem das seções'} base={base} era={listar(m.antes, m.depois, 'del')} ficou={listar(m.depois, m.antes, 'ins')} />;
}

const TEXTOS = ['comoAveriguar', 'dica', 'referencia'];
const Textos = ({ item }) => (
  <dl className="dados uma">{TEXTOS.filter(c => item[c]).map(c => <div key={c}><dt>{CAMPOS[c]}</dt><dd>{item[c]}</dd></div>)}</dl>
);

/** Só a comparação, sem cabeçalho. `base`: número da versão de onde se partiu. */
export function Comparacao({ m, antes, depois, base }) {
  if (m.tipo === 'alterada') {
    return m.campos.map(c => (c === 'imagem'
      ? <Lados key={c} titulo="Imagem" base={base} era={<Imagem item={m.antes} />} ficou={<Imagem item={m.depois} />} />
      : <ParTexto key={c} titulo={c === 'pergunta' ? 'Texto da pergunta' : CAMPOS[c]} base={base} antes={valorEmTexto(c, m.antes, antes)} depois={valorEmTexto(c, m.depois, depois)} />));
  }
  if (m.tipo === 'criada') {
    const faltam = m.depois.tipo === 'triagem' ? [] : TEXTOS.filter(c => !m.depois[c]);
    return (
      <>
        <div><h3>{m.depois.pergunta || 'Sem texto'}</h3><p className="apoio">{antes.arquivados?.some(i => i.id === m.id) ? `Estava arquivada na versão ${base}.` : `Não existia na versão ${base}.`}</p></div>
        <Textos item={m.depois} />
        {faltam.length > 0 && <p className="apoio">Ainda sem: {faltam.map(c => CAMPOS[c].toLowerCase()).join(', ')}.</p>}
      </>
    );
  }
  if (m.tipo === 'retirada') {
    const soltas = m.antes.tipo === 'triagem' ? antes.itens.filter(i => triagensDe(i).includes(m.id) && depois.itens.some(d => d.id === i.id && triagensDe(d).length === 0)).length : 0;
    return (
      <>
        <div><small>Como era, na versão {base}</small><h3>{m.antes.pergunta}</h3></div>
        <Textos item={m.antes} />
        {soltas > 0 && <p>{soltas === 1 ? 'A pergunta que ela controlava passa a aparecer sempre.' : `As ${soltas} perguntas que ela controlava passam a aparecer sempre.`}</p>}
        <p className="apoio">As vistorias antigas continuam com esta pergunta.</p>
      </>
    );
  }
  if (m.tipo === 'ordem') return <ParOrdem m={m} depois={depois} base={base} />;
  if (m.acao === 'criada') return <p>A seção <strong>{m.depois}</strong> não existia na versão {base}.</p>;
  if (m.acao === 'removida') return <p>A seção <strong>{m.antes}</strong> existia na versão {base} e foi removida.</p>;
  return <ParTexto titulo={{ renomeada: 'Nome da seção', relatorio: 'Nome no PDF e no Excel', grupo: 'Nome do grupo' }[m.acao]} base={base} antes={m.antes} depois={m.depois} />;
}

const ondeFica = (m, conteudo) => [m.secaoId && secaoDe(conteudo, m.secaoId), m.tipo !== 'secao' && m.acao !== 'grupos' && m.grupo].filter(Boolean).join(' › ');

export function Detalhe({ m, antes, depois, base, quando, acoes }) {
  const onde = ondeFica(m, m.tipo === 'retirada' || m.acao === 'removida' ? antes : depois);
  return (
    <div className="detalhe">
      <div>
        <div className="selos"><SeloMudanca {...m} />{quando && <small>{quandoBr(quando)}</small>}</div>
        {onde && <p className="apoio" style={{ marginTop: 8 }}>{onde}</p>}
      </div>
      {!['criada', 'retirada'].includes(m.tipo) && <h2>{tituloDaMudanca(m, depois)}</h2>}
      <Comparacao m={m} antes={antes} depois={depois} base={base} />
      {(m.tipo === 'ordem' || (m.tipo === 'alterada' && m.campos.some(c => c !== 'imagem'))) && <p className="apoio">O que está destacado é o que mudou.</p>}
      {acoes && <div className="linha-botoes">{acoes}</div>}
    </div>
  );
}
