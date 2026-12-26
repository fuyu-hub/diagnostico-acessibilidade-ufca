import { useId, useMemo, useState } from 'react';
import { IconAlertTriangle, IconDownload, IconFilter, IconSearch, IconUpload } from '@tabler/icons-react';
import { classificarNota } from '../src/dados/classificacao';
import {
  DIMENSOES, FAIXAS, MINIMO_CONFIAVEL, analisar, analiseParaCsv, comparar, importada, maisRecentes, opcoesDe, parecidos, recortar,
} from './calculos';
import { baixar, dataBr, hoje, localDe, texto } from './formato';
import { Alterna, Aviso, Botao, Janela, LinhaBarra, Marcar, Pagina } from './pecas';
import { ir } from './rota';
import { useCelular } from './uso';

const VAZIO = { cidade: null, rede: null, nivel: null, periodo: 'tudo', de: '', ate: '', origem: null, soRecentes: true };
const PERIODOS = { tudo: 'Todo o período', mes: 'Últimos 30 dias', ano: 'Este ano', datas: 'Escolher datas…' };
const vistorias = n => `${n} ${n === 1 ? 'vistoria' : 'vistorias'}`;
const frase = s => s.charAt(0) + s.slice(1).toLowerCase();
const semNumero = s => s.replace(/^\d+\.\s*/, '');

const haDias = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const datasDe = f => ({ mes: { de: haDias(30), ate: '' }, ano: { de: `${hoje().slice(0, 4)}-01-01`, ate: '' }, datas: { de: f.de, ate: f.ate } }[f.periodo] ?? { de: '', ate: '' });

export default function Analise({ registros, filtros, onFiltros }) {
  const f = filtros ?? VAZIO;
  const [dimensao, setDimensao] = useState('cidade');
  const [todosItens, setTodosItens] = useState(false);
  const [janela, setJanela] = useState(''); // '' | filtros | parecidos
  const celular = useCelular();
  const id = useId();

  const recorte = useMemo(() => recortar(registros, { ...f, ...datasDe(f) }), [registros, f]);
  const base = useMemo(() => (f.soRecentes ? maisRecentes(recorte) : recorte), [recorte, f.soRecentes]);
  const a = useMemo(() => analisar(base), [base]);
  const grupos = useMemo(() => comparar(base, dimensao), [base, dimensao]);
  const pares = useMemo(() => (f.soRecentes ? parecidos(base) : []), [base, f.soRecentes]);

  const mudar = campos => onFiltros({ ...f, ...campos });
  const temImportada = registros.some(importada);
  const ligados = [f.cidade !== null, f.rede !== null, f.nivel !== null, f.periodo !== 'tudo', f.origem !== null, !f.soRecentes].filter(Boolean).length;
  const extras = [f.origem !== null, !f.soRecentes].filter(Boolean).length;
  const deFora = recorte.length - base.length;
  const itens = todosItens ? a.itens : a.itens.slice(0, 5);
  const geral = classificarNota(a.media);

  const campo = (chave, rotulo, conteudo) => <div key={chave} className="campo compacto"><label htmlFor={id + chave}>{rotulo}</label>{conteudo(id + chave)}</div>;
  const principais = pre => (
    <>
      {Object.entries(DIMENSOES).map(([d, rotulo]) => campo(pre + d, rotulo, i => (
        <select id={i} value={f[d] === null ? 'todas' : `v:${f[d]}`} onChange={e => mudar({ [d]: e.target.value === 'todas' ? null : e.target.value.slice(2) })}>
          <option value="todas">{d === 'nivel' ? 'Todos' : 'Todas'}</option>
          {opcoesDe(registros, d).map(o => <option key={o.chave} value={`v:${o.chave}`}>{o.rotulo}</option>)}
        </select>
      )))}
      {campo(`${pre}periodo`, 'Período', i => (
        <select id={i} value={f.periodo} onChange={e => mudar({ periodo: e.target.value })}>{Object.entries(PERIODOS).map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}</select>
      ))}
      {f.periodo === 'datas' && (
        <>
          {campo(`${pre}de`, 'De', i => <input id={i} type="date" value={f.de} max={f.ate || undefined} onChange={e => mudar({ de: e.target.value })} />)}
          {campo(`${pre}ate`, 'Até', i => <input id={i} type="date" value={f.ate} min={f.de || undefined} onChange={e => mudar({ ate: e.target.value })} />)}
        </>
      )}
    </>
  );

  const semNada = base.length === 0;
  return (
    <Pagina titulo="Análise geral"
      sub={registros.length > 0 && <span role="status">{vistorias(base.length)}{f.soRecentes ? ', a mais recente de cada local' : ', com todas de cada local'}{deFora > 0 && ` (${deFora} ${deFora === 1 ? 'anterior ficou' : 'anteriores ficaram'} de fora)`}</span>}
      acoes={!semNada && <Botao icone={IconDownload} onClick={() => baixar(`analise-${hoje()}.csv`, analiseParaCsv(base), 'text/csv;charset=utf-8')}>Baixar planilha</Botao>}
    >
      {registros.length > 0 && (celular ? (
        <div className="linha-botoes">
          <Botao icone={IconFilter} onClick={() => setJanela('filtros')}>{ligados ? `Filtros (${ligados})` : 'Filtros'}</Botao>
          {ligados > 0 && <Botao tipo="texto" onClick={() => onFiltros(VAZIO)}>Limpar</Botao>}
        </div>
      ) : (
        <div className="filtros" role="group" aria-label="Filtros">
          {principais('p')}
          <div className="linha-botoes">
            <Botao icone={IconFilter} onClick={() => setJanela('filtros')}>{extras ? `Mais filtros (${extras})` : 'Mais filtros'}</Botao>
            {ligados > 0 && <Botao tipo="texto" onClick={() => onFiltros(VAZIO)}>Limpar</Botao>}
          </div>
        </div>
      ))}

      {semNada && (
        <section className="bloco">
          <h2>{registros.length ? 'Nenhuma vistoria com estes filtros' : 'Ainda não há vistorias para analisar'}</h2>
          <p>{registros.length ? 'Mude ou limpe os filtros para ver a análise.' : 'A análise aparece aqui quando a primeira vistoria for concluída no app. Se você tem vistorias antigas, pode importá-las.'}</p>
          {registros.length ? <Botao onClick={() => onFiltros(VAZIO)}>Limpar filtros</Botao> : <Botao tipo="principal" icone={IconUpload} onClick={() => ir('vistorias', 'importar')}>Importar vistorias antigas</Botao>}
        </section>
      )}

      {!semNada && (
        <>
          {base.length < MINIMO_CONFIAVEL && (
            <Aviso tom="am" icone={IconAlertTriangle}><strong>São poucas vistorias.</strong> Com menos de {MINIMO_CONFIAVEL}, uma única escola muda muito as médias. Use os números só como indício.</Aviso>
          )}

          <div className="duas">
            <section className="bloco">
              <h2>IAA médio</h2>
              <div className="media"><strong>{geral.notaFormatada}</strong><div>{frase(geral.rotulo)}<p className="apoio">de 0 a 10</p></div></div>
              <div className="regua" aria-hidden="true">
                {FAIXAS.map(x => <span key={x.rotulo} style={{ background: x.dot }} />)}
                {a.media !== null && <i style={{ left: `${a.media * 10}%` }} />}
                <small>0</small><small>4</small><small>7</small><small><span>9</span><span>10</span></small>
              </div>
            </section>
            <section className="bloco">
              <h2>Como as vistorias se dividem</h2>
              <div className="partes" aria-hidden="true">{a.faixas.filter(x => x.n).map(x => <span key={x.rotulo} style={{ flex: `${x.n} 1 0`, background: x.cor }} />)}</div>
              <ul className="legenda">{a.faixas.map(x => <li key={x.rotulo}><span style={{ background: x.cor }} aria-hidden="true" />{frase(x.rotulo)}<strong>{x.n}</strong></li>)}</ul>
            </section>
          </div>

          <section className="bloco">
            <div><h2>IAA médio por categoria</h2><p className="apoio">Da pior para a melhor</p></div>
            <ul className="barras">
              {a.secoes.map(s => (
                <LinhaBarra key={s.id} nome={semNumero(s.nome)} parte={(s.media ?? 0) * 10} valor={classificarNota(s.media).notaFormatada}
                  base={a.secoes.every(x => x.n === base.length) ? null : s.n ? vistorias(s.n) : 'Não se aplica'} />
              ))}
            </ul>
          </section>

          {a.itens.length > 0 && (
            <section className="bloco">
              <div><h2>O que mais falha nas escolas</h2><p className="apoio">Itens com mais respostas “Não conforme”, só onde o item se aplica</p></div>
              <ul className="barras riscadas">
                {itens.map(i => <LinhaBarra key={i.id} nome={<><b>{i.numero}</b>&ensp;{i.pergunta}</>} parte={i.pct} valor={`${Math.round(i.pct)}%`} base={`${i.nao} de ${i.aplicaveis}`} />)}
              </ul>
              {a.itens.length > 5 && <Botao tipo="texto" aria-expanded={todosItens} onClick={() => setTodosItens(v => !v)}>{todosItens ? 'Mostrar só os 5 primeiros' : `Ver todos os ${a.itens.length} itens`}</Botao>}
            </section>
          )}

          <section className="bloco">
            <h2>Comparar as médias</h2>
            <div className="comparar"><Alterna rotulo="Comparar por" valor={dimensao} onMudar={setDimensao} opcoes={[['cidade', 'Cidade'], ['rede', 'Rede'], ['nivel', 'Nível']]} /></div>
            <ul className="barras">{grupos.map(g => <LinhaBarra key={g.chave} nome={g.rotulo} parte={(g.media ?? 0) * 10} valor={classificarNota(g.media).notaFormatada} base={g.n ? vistorias(g.n) : 'Não se aplica'} />)}</ul>
            {dimensao === 'nivel' && <p className="apoio">Escola com mais de um nível entra em cada um deles.</p>}
          </section>

          {pares.length > 0 && (
            <Aviso tom="azul" icone={IconSearch} acao={<Botao onClick={() => setJanela('parecidos')}>Conferir</Botao>}>
              <strong>{pares.length} {pares.length === 1 ? 'par' : 'pares'} de endereços parecidos.</strong> Pode ser o mesmo local escrito de dois jeitos.
            </Aviso>
          )}
        </>
      )}

      {janela === 'filtros' && (
        <Janela titulo="Filtros" onFechar={() => setJanela('')} botoes={(
          <><Botao onClick={() => onFiltros(VAZIO)}>Limpar</Botao><Botao tipo="principal" onClick={() => setJanela('')}>Ver {vistorias(base.length)}</Botao></>
        )}>
          <div className="filtros">{principais('j')}</div>
          {temImportada && campo('jorigem', 'Origem', i => (
            <select id={i} value={f.origem ?? ''} onChange={e => mudar({ origem: e.target.value || null })}>
              <option value="">Todas</option><option value="app">Enviadas pelo app</option><option value="importada">Importadas</option>
            </select>
          ))}
          <Marcar checked={f.soRecentes} onChange={e => mudar({ soRecentes: e.target.checked })}>Contar só a vistoria mais recente de cada local</Marcar>
        </Janela>
      )}
      {janela === 'parecidos' && (
        <Janela titulo="Endereços parecidos" onFechar={() => setJanela('')}>
          <p>Podem ser o mesmo local escrito de outro jeito, ou blocos diferentes. Hoje contam separados.</p>
          <ul className="lista">
            {pares.map(par => (
              <li key={par.map(r => r.id).join()} style={{ padding: '10px 0' }}>
                {par.map(r => <button key={r.id} type="button" className="local" onClick={() => ir('vistorias', r.id)}><strong>{localDe(r)}</strong><small>{texto(r.ficha?.cidade)} · {dataBr(r.ficha?.data) || dataBr(r.enviadaEm)}</small></button>)}
              </li>
            ))}
          </ul>
        </Janela>
      )}
    </Pagina>
  );
}
