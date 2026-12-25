import { useMemo, useState } from 'react';
import {
  criarItem, criarSecao, gruposDaSecao, moverGrupo, moverItem, moverSecao, mudarSecao, nomeDaSecao, removerSecao, renomearGrupo, restaurarItem,
} from '../edicao';
import { normalizar as semAcento } from '../formato';

function Setas({ nome, primeiro, ultimo, onMover }) {
  return (
    <span className="setas">
      <button type="button" aria-label={`Subir ${nome}`} disabled={primeiro} onClick={() => onMover(-1)}>↑</button>
      <button type="button" aria-label={`Descer ${nome}`} disabled={ultimo} onClick={() => onMover(1)}>↓</button>
    </span>
  );
}

export default function ListaSecoes({ conteudo, secaoId, onSecao, onMudar, onAbrir }) {
  const [busca, setBusca] = useState('');
  const [verArquivadas, setVerArquivadas] = useState(false);
  const secao = conteudo.secoes.find(s => s.id === secaoId) ?? conteudo.secoes[0];
  const posicao = conteudo.secoes.indexOf(secao);
  const grupos = gruposDaSecao(conteudo, secao.id);
  const numeros = useMemo(() => new Map(conteudo.itens.filter(i => i.tipo === 'tecnico').map((i, k) => [i.id, k + 1])), [conteudo]);

  const alvo = semAcento(busca.trim());
  const achados = alvo ? conteudo.itens.filter(i => semAcento(`${i.pergunta} ${i.dica ?? ''} ${i.comoAveriguar ?? ''} ${i.referencia ?? ''}`).includes(alvo)) : null;

  const rotulo = i => (i.tipo === 'triagem' ? 'Triagem' : numeros.get(i.id));
  const linha = i => <button type="button" className="texto" onClick={() => onAbrir(i.id)}><strong>{rotulo(i)}</strong> {i.pergunta || <em>Sem texto</em>}</button>;

  function novaPergunta(subgrupo, tipo) {
    const { conteudo: novo, id } = criarItem(conteudo, { secaoId: secao.id, subgrupo, tipo });
    onMudar(novo);
    onAbrir(id);
  }

  function novoGrupo() {
    const nome = window.prompt('Nome do grupo novo. Ele começa com uma pergunta, que você escreve em seguida.')?.trim();
    if (nome) novaPergunta(nome, 'tecnico');
  }

  function novaSecao() {
    const nome = window.prompt('Nome da seção nova:')?.trim();
    if (!nome) return;
    const { conteudo: novo, id } = criarSecao(conteudo, nome);
    onMudar(novo);
    onSecao(id);
  }

  function mudarNomeDoGrupo(de) {
    const para = window.prompt('Nome do grupo:', de)?.trim();
    if (para && para !== de) onMudar(renomearGrupo(conteudo, secao.id, de, para));
  }

  return (
    <>
      <label className="busca">
        Buscar no checklist
        <input type="search" value={busca} onChange={e => setBusca(e.target.value)} />
      </label>

      {achados ? (
        <section aria-label="Resultado da busca">
          <p role="status" className="apoio">{achados.length} {achados.length === 1 ? 'pergunta encontrada' : 'perguntas encontradas'}</p>
          <ul className="perguntas">{achados.map(i => <li key={i.id}>{linha(i)}</li>)}</ul>
        </section>
      ) : (
        <div className="colunas">
          <nav aria-label="Seções">
            <ol className="secoes">
              {conteudo.secoes.map(s => (
                <li key={s.id}>
                  <button type="button" className="texto" aria-current={s === secao ? 'true' : undefined} onClick={() => onSecao(s.id)}>
                    {s.nome} <small>{conteudo.itens.filter(i => i.secaoId === s.id && i.tipo === 'tecnico').length}</small>
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" onClick={novaSecao}>Nova seção</button>
          </nav>

          <section aria-labelledby="titulo-secao">
            <div className="cabecalho-secao">
              <h2 id="titulo-secao">{secao.nome}</h2>
              <Setas nome={`a seção ${nomeDaSecao(secao)}`} primeiro={posicao === 0} ultimo={posicao === conteudo.secoes.length - 1} onMover={p => onMudar(moverSecao(conteudo, secao.id, p))} />
            </div>
            <details>
              <summary><span>Nome da seção</span></summary>
              <div className="campos">
                <label>Nome no app<input value={nomeDaSecao(secao)} onChange={e => onMudar(mudarSecao(conteudo, secao.id, { nome: e.target.value }))} /></label>
                <label>Nome no PDF e no Excel<input value={secao.categoria ?? ''} placeholder={nomeDaSecao(secao)} onChange={e => onMudar(mudarSecao(conteudo, secao.id, { categoria: e.target.value || undefined }))} /></label>
                {grupos.length === 0 && conteudo.secoes.length > 1 && <button type="button" className="perigo" onClick={() => onMudar(removerSecao(conteudo, secao.id))}>Remover seção vazia</button>}
              </div>
            </details>

            {grupos.length === 0 && <p className="vazio">Esta seção está vazia. Crie um grupo ou traga perguntas de outra seção.</p>}
            {grupos.map((g, k) => {
              const itens = conteudo.itens.filter(i => i.secaoId === secao.id && i.subgrupo === g);
              return (
                <section key={g} className="grupo" aria-label={g}>
                  <div className="cabecalho-secao">
                    <h3>{g}</h3>
                    <button type="button" className="texto" aria-label={`Renomear o grupo ${g}`} onClick={() => mudarNomeDoGrupo(g)}>Renomear</button>
                    <Setas nome={`o grupo ${g}`} primeiro={k === 0} ultimo={k === grupos.length - 1} onMover={p => onMudar(moverGrupo(conteudo, secao.id, g, p))} />
                  </div>
                  <ul className="perguntas">
                    {itens.map((i, n) => (
                      <li key={i.id}>
                        {linha(i)}
                        <Setas nome={i.tipo === 'triagem' ? `a triagem ${i.pergunta}` : `a pergunta ${rotulo(i)}`} primeiro={n === 0} ultimo={n === itens.length - 1} onMover={p => onMudar(moverItem(conteudo, i.id, p))} />
                      </li>
                    ))}
                  </ul>
                  <div className="ferramentas">
                    <button type="button" onClick={() => novaPergunta(g, 'tecnico')}>Nova pergunta</button>
                    <button type="button" onClick={() => novaPergunta(g, 'triagem')}>Nova triagem</button>
                  </div>
                </section>
              );
            })}
            <button type="button" onClick={novoGrupo}>Novo grupo</button>
          </section>
        </div>
      )}

      {conteudo.arquivados.length > 0 && (
        <details open={verArquivadas} onToggle={e => setVerArquivadas(e.currentTarget.open)}>
          <summary><span>Perguntas arquivadas ({conteudo.arquivados.length})</span></summary>
          <p className="apoio">Não aparecem em vistorias novas. As vistorias antigas continuam com elas.</p>
          <ul className="perguntas">
            {conteudo.arquivados.map(i => (
              <li key={i.id}><span>{i.pergunta || <em>Sem texto</em>}</span><button type="button" onClick={() => onMudar(restaurarItem(conteudo, i.id))}>Restaurar</button></li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
