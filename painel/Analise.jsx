import { useMemo, useState } from 'react';
import { classificarNota } from '../src/dados/classificacao';
import {
  DIMENSOES, MINIMO_CONFIAVEL, analisar, analiseParaCsv, comparar, importada, maisRecentes, opcoesDe, parecidos, recortar,
} from './calculos';
import { baixar, dataBr, hoje, localDe, texto } from './formato';

const SEM_FILTRO = { cidade: null, rede: null, nivel: null, de: '', ate: '', origem: null };
const vistorias = n => `${n} ${n === 1 ? 'vistoria' : 'vistorias'}`;

/** Tabela em que uma coluna é uma barra: o gráfico e os números são a mesma coisa. */
function TabelaBarras({ titulo, colunas, linhas }) {
  return (
    <table className="barras">
      <caption>{titulo}</caption>
      <thead><tr>{colunas.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
      <tbody>
        {linhas.map(l => (
          <tr key={l.chave}>
            <th scope="row">{l.nome}</th>
            <td>
              <span className="medida">
                <span className="trilho" aria-hidden="true"><span style={{ width: `${l.parte}%`, background: l.cor }} /></span>
                <strong>{l.valor}</strong>
              </span>
            </td>
            <td>{l.base}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const linhaDeNota = ({ chave, nome, media, n }) => ({
  chave, nome, parte: (media ?? 0) * 10, valor: classificarNota(media).notaFormatada, base: n ? vistorias(n) : 'Não se aplica',
});

export default function Analise({ registros, onAbrir }) {
  const [filtros, setFiltros] = useState(SEM_FILTRO);
  const [soRecentes, setSoRecentes] = useState(true);
  const [dimensao, setDimensao] = useState('cidade');
  const [todosItens, setTodosItens] = useState(false);

  const recorte = useMemo(() => recortar(registros, filtros), [registros, filtros]);
  const base = useMemo(() => (soRecentes ? maisRecentes(recorte) : recorte), [recorte, soRecentes]);
  const a = useMemo(() => analisar(base), [base]);
  const grupos = useMemo(() => comparar(base, dimensao), [base, dimensao]);
  const pares = useMemo(() => (soRecentes ? parecidos(base) : []), [base, soRecentes]);

  const mudar = (campo, valor) => setFiltros(f => ({ ...f, [campo]: valor }));
  const filtrando = JSON.stringify(filtros) !== JSON.stringify(SEM_FILTRO);
  const deFora = recorte.length - base.length;
  const itens = todosItens ? a.itens : a.itens.slice(0, 10);

  return (
    <main>
      <h1>Análise geral</h1>

      <div className="ferramentas filtros" role="group" aria-label="Filtros">
        {Object.entries(DIMENSOES).map(([d, rotulo]) => (
          <label key={d}>
            {rotulo}
            <select value={filtros[d] === null ? 'todas' : `v:${filtros[d]}`} onChange={e => mudar(d, e.target.value === 'todas' ? null : e.target.value.slice(2))}>
              <option value="todas">{d === 'nivel' ? 'Todos' : 'Todas'}</option>
              {opcoesDe(registros, d).map(o => <option key={o.chave} value={`v:${o.chave}`}>{o.rotulo}</option>)}
            </select>
          </label>
        ))}
        {registros.some(importada) && (
          <label>
            Origem
            <select value={filtros.origem ?? ''} onChange={e => mudar('origem', e.target.value || null)}>
              <option value="">Todas</option>
              <option value="app">Enviadas pelo app</option>
              <option value="importada">Importadas</option>
            </select>
          </label>
        )}
        <label>De<input type="date" value={filtros.de} max={filtros.ate || undefined} onChange={e => mudar('de', e.target.value)} /></label>
        <label>Até<input type="date" value={filtros.ate} min={filtros.de || undefined} onChange={e => mudar('ate', e.target.value)} /></label>
        {filtrando && <button type="button" onClick={() => setFiltros(SEM_FILTRO)}>Limpar filtros</button>}
      </div>
      <label className="opcao">
        <input type="checkbox" checked={soRecentes} onChange={e => setSoRecentes(e.target.checked)} />
        Contar só a vistoria mais recente de cada local
      </label>

      <p role="status" className="apoio">
        Análise de {vistorias(base.length)}.{deFora > 0 && ` ${vistorias(deFora)} ${deFora === 1 ? 'anterior' : 'anteriores'} do mesmo local ${deFora === 1 ? 'ficou' : 'ficaram'} de fora.`}
      </p>

      {base.length === 0 ? (
        <p className="vazio">{registros.length ? 'Nenhuma vistoria corresponde aos filtros.' : 'A análise aparece aqui quando chegarem as primeiras vistorias.'}</p>
      ) : (
        <>
          {base.length < MINIMO_CONFIAVEL && (
            <p className="atencao"><strong>Poucas vistorias.</strong> Com menos de {MINIMO_CONFIAVEL}, uma única escola muda muito as médias. Use os números só como indício.</p>
          )}

          <div className="resumo">
            <section aria-labelledby="t-media">
              <h2 id="t-media">IAA médio</h2>
              <p className="numero">{classificarNota(a.media).notaFormatada}</p>
              <p className="apoio">De 0 a 10, {classificarNota(a.media).rotulo.toLowerCase()}</p>
            </section>
            <TabelaBarras titulo="Vistorias por faixa do IAA" colunas={['Faixa', 'Quantidade', 'Parte do total']}
              linhas={a.faixas.map(f => ({
                chave: f.rotulo, nome: f.rotulo.toLowerCase(), cor: f.cor, valor: f.n,
                parte: (f.n / a.total) * 100, base: `${Math.round((f.n / a.total) * 100)}%`,
              }))} />
          </div>

          <TabelaBarras titulo="IAA médio por categoria, da pior para a melhor" colunas={['Categoria', 'IAA médio', 'Base']}
            linhas={a.secoes.map(s => linhaDeNota({ ...s, chave: s.id }))} />

          <TabelaBarras titulo="Itens mais descumpridos" colunas={['Item', 'Respostas “Não”', 'Base']}
            linhas={itens.map(i => ({
              chave: i.id, nome: `${i.numero}. ${i.pergunta}`, parte: i.pct, valor: `${Math.round(i.pct)}%`, base: `${i.nao} de ${i.aplicaveis}`,
            }))} />
          <p className="apoio">A base conta só as vistorias em que o item se aplica.</p>
          {a.itens.length > 10 && (
            <button type="button" className="texto" aria-expanded={todosItens} onClick={() => setTodosItens(v => !v)}>
              {todosItens ? 'Mostrar só os 10 primeiros' : `Mostrar todos os ${a.itens.length} itens com algum “Não”`}
            </button>
          )}

          <label className="comparar">
            Comparar por
            <select value={dimensao} onChange={e => setDimensao(e.target.value)}>
              {Object.entries(DIMENSOES).map(([d, rotulo]) => <option key={d} value={d}>{rotulo}</option>)}
            </select>
          </label>
          <TabelaBarras titulo={`IAA médio por ${DIMENSOES[dimensao].toLowerCase()}`} colunas={[DIMENSOES[dimensao], 'IAA médio', 'Base']}
            linhas={grupos.map(g => linhaDeNota({ ...g, nome: g.rotulo }))} />
          {dimensao === 'nivel' && <p className="apoio">Escola com mais de um nível entra em cada um deles.</p>}

          {pares.length > 0 && (
            <details>
              <summary><span>Endereços parecidos para conferir ({pares.length})</span></summary>
              <p className="apoio">Podem ser o mesmo local escrito de outro jeito, ou blocos diferentes. Hoje contam separados.</p>
              <ul>
                {pares.map(par => (
                  <li key={par.map(r => r.id).join()}>
                    {par.map(r => (
                      <button key={r.id} type="button" className="texto" onClick={() => onAbrir(r.id)}>
                        {localDe(r)}, {texto(r.ficha?.cidade)} ({dataBr(r.ficha?.data) || dataBr(r.enviadaEm)})
                      </button>
                    ))}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <div className="ferramentas">
            <button type="button" onClick={() => baixar(`analise-${hoje()}.csv`, analiseParaCsv(base), 'text/csv;charset=utf-8')}>Baixar análise em CSV</button>
          </div>
        </>
      )}
    </main>
  );
}
