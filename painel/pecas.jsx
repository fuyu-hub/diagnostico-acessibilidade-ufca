// Peças usadas em todas as telas do painel.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { IconArrowLeft, IconCheck, IconChevronDown, IconDots, IconX } from '@tabler/icons-react';
import { classificarNota } from '../src/dados/classificacao';
import { ContextoPergunta, useAbrirAparencia } from './uso';
import { comoChegou, useEndereco, voltar } from './rota';

/** Moldura de uma tela. `volta`: { para: [partes da rota], nome }. `rodape`: ações fixas embaixo, no celular. */
export function Pagina({ titulo, sub, acoes, volta, rodape, children }) {
  const h1 = useRef(null);
  const endereco = useEndereco();
  const abrirAparencia = useAbrirAparencia();

  useLayoutEffect(() => {
    const { chegada, posicao } = comoChegou();
    window.scrollTo(0, chegada === 'volta' ? posicao : 0);
    if (chegada !== 'inicio') h1.current?.focus({ preventScroll: true });
  }, [endereco]);

  const irAtras = () => voltar(...volta.para);
  return (
    <div className={rodape ? 'pagina com-rodape' : 'pagina'}>
      <header className="topo">
        {volta
          ? <BotaoIcone nome={`Voltar para ${volta.nome}`} icone={IconArrowLeft} onClick={irAtras} />
          : <img src="/favicon.svg" alt="" width="30" height="30" />}
        <span className={volta ? 'topo-nome forte' : 'topo-nome'}>{volta ? volta.nome : 'Painel da equipe'}</span>
        <BotaoIcone nome="Aparência e sair" icone={IconDots} onClick={abrirAparencia} />
      </header>
      <main>
        {volta && <button type="button" className="texto volta" onClick={irAtras}><IconArrowLeft size={18} aria-hidden="true" />{volta.nome}</button>}
        <div className="cabeca">
          <div>
            <h1 ref={h1} tabIndex={-1}>{titulo}</h1>
            {sub && <div className="sub">{sub}</div>}
          </div>
          {acoes && <div className="acoes">{acoes}</div>}
        </div>
        {children}
      </main>
      {rodape && <div className="rodape">{rodape}</div>}
    </div>
  );
}

export const BotaoIcone = ({ nome, icone: Icone, ...resto }) => (
  <button type="button" className="icone" aria-label={nome} title={nome} {...resto}><Icone size={21} aria-hidden="true" /></button>
);

export function Botao({ icone: Icone, tipo = '', cheio, children, ...resto }) {
  return <button type="button" className={`${tipo}${cheio ? ' cheio' : ''}`} {...resto}>{Icone && <Icone size={19} aria-hidden="true" />}{children}</button>;
}

/** tom: verde | verm | am | azul | cin */
export const Selo = ({ tom = 'cin', icone: Icone, children }) => <span className={`selo t-${tom}`}>{Icone && <Icone size={15} aria-hidden="true" />}{children}</span>;

export const Aviso = ({ tom, icone: Icone, acao, children, ...resto }) => (
  <div className={`aviso t-${tom}`} {...resto}>{Icone && <Icone size={22} aria-hidden="true" />}<div>{children}</div>{acao}</div>
);

/** Nota do IAA com o ponto da cor da faixa: a cor nunca aparece sozinha. */
export function Nota({ nota, nome = true, grande }) {
  const c = classificarNota(nota);
  return (
    <span className={grande ? 'nota grande' : 'nota'}>
      <span className="ponto" style={{ background: c.dot }} aria-hidden="true" />
      <strong>{c.notaFormatada}</strong>
      <span className={nome ? undefined : 'so-leitor'}>{frase(c.rotulo)}</span>
    </span>
  );
}
const frase = s => s.charAt(0) + s.slice(1).toLowerCase();

/** Escolha única entre poucas opções: [[valor, nome, Icone?]]. */
export function Alterna({ rotulo, opcoes, valor, onMudar }) {
  return (
    <div className="alterna" role="group" aria-label={rotulo} style={{ gridTemplateColumns: `repeat(${opcoes.length}, minmax(0, 1fr))` }}>
      {opcoes.map(([v, nome, Icone]) => (
        <button key={v} type="button" aria-pressed={v === valor} onClick={() => onMudar(v)}>{Icone && <Icone size={18} aria-hidden="true" />}<span>{nome}</span></button>
      ))}
    </div>
  );
}

/** Abas: [[valor, nome, número?]]. */
export const Abas = ({ rotulo, opcoes, valor, onMudar }) => (
  <div className="abas" role="group" aria-label={rotulo}>
    {opcoes.map(([v, nome, n]) => <button key={v} type="button" aria-pressed={v === valor} onClick={() => onMudar(v)}>{nome}{n !== undefined && <small>{n}</small>}</button>)}
  </div>
);

export function Marcar({ children, ...resto }) {
  const id = useId();
  return <div className="marcar"><input id={id} type="checkbox" {...resto} /><label htmlFor={id}>{children}</label></div>;
}

/** Botão que abre uma lista curta de ações: [{ nome, fazer, perigo, desligado }]. */
export function Menu({ nome, icone: Icone, soIcone, itens, disabled }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef(null);
  const botao = useRef(null);

  useEffect(() => {
    if (!aberto) return undefined;
    const fora = e => { if (!caixa.current?.contains(e.target)) setAberto(false); };
    const tecla = e => { if (e.key === 'Escape') { setAberto(false); botao.current?.focus(); } };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('focusin', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('focusin', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);

  return (
    <div className="menu" ref={caixa}>
      <button ref={botao} type="button" className={soIcone ? 'icone' : ''} aria-expanded={aberto} aria-label={soIcone ? nome : undefined} title={soIcone ? nome : undefined} disabled={disabled} onClick={() => setAberto(a => !a)}>
        <Icone size={soIcone ? 21 : 19} aria-hidden="true" />{!soIcone && <>{nome}<IconChevronDown size={16} aria-hidden="true" /></>}
      </button>
      {aberto && (
        <div className="menu-lista">
          {itens.filter(Boolean).map(i => (
            <button key={i.nome} type="button" className={i.perigo ? 'texto-perigo' : ''} disabled={i.desligado} onClick={() => { setAberto(false); botao.current?.focus(); i.fazer(); }}>{i.nome}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Janela sobre a tela: no centro no computador, vinda de baixo no celular. Montada, está aberta. */
export function Janela({ titulo, children, botoes, onFechar, travada, estreita }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} className={estreita ? 'estreita' : undefined}
      onCancel={e => { e.preventDefault(); if (!travada) onFechar(); }}
      onClick={e => { if (e.target === ref.current && !travada) onFechar(); }}>
      <div className="janela">
        <div className="janela-topo"><h2 id={id}>{titulo}</h2><BotaoIcone nome="Fechar" icone={IconX} disabled={travada} onClick={onFechar} /></div>
        {children}
        {botoes && <div className="janela-botoes">{botoes}</div>}
      </div>
    </dialog>
  );
}

/** Perguntas curtas do painel, no lugar das caixas do navegador. */
export function ProvedorPergunta({ children }) {
  const [p, setP] = useState(null);
  const [valor, setValor] = useState('');
  const id = useId();
  const perguntar = useCallback(dados => new Promise(resolver => { setValor(dados.valor ?? ''); setP({ ...dados, resolver }); }), []);
  const responder = r => { setP(null); p.resolver(r); };
  const falta = p?.campo && !p.podeVazio && !valor.trim();
  const confirmar = () => { if (!falta) responder(p.campo ? valor.trim() : true); };
  return (
    <ContextoPergunta.Provider value={perguntar}>
      {children}
      {p && (
        <Janela titulo={p.titulo} onFechar={() => responder(null)} botoes={(
          <>
            <Botao onClick={() => responder(null)}>Cancelar</Botao>
            <Botao tipo={p.perigo ? 'perigo-cheio' : 'principal'} disabled={falta} onClick={confirmar}>{p.confirmar}</Botao>
          </>
        )}>
          {[].concat(p.texto ?? []).map(t => <p key={t}>{t}</p>)}
          {p.campo && (
            <form className="campo" onSubmit={e => { e.preventDefault(); confirmar(); }}>
              <label htmlFor={id}>{p.campo}</label>
              <input id={id} autoFocus maxLength={200} value={valor} onChange={e => setValor(e.target.value)} />
              {p.ajuda && <p className="apoio">{p.ajuda}</p>}
            </form>
          )}
        </Janela>
      )}
    </ContextoPergunta.Provider>
  );
}

export const Passos = ({ nomes, atual }) => (
  <ol className="passos">
    {nomes.map((n, i) => (
      <li key={n} aria-current={i === atual ? 'step' : undefined} className={i < atual ? 'feito' : undefined}>
        <span className="passo-n">{i < atual ? <IconCheck size={16} aria-label="Feito" /> : i + 1}</span><span className="passo-nome">{n}</span>
      </li>
    ))}
  </ol>
);

/** Uma medida: nome, barra e número. */
export const LinhaBarra = ({ nome, parte, valor, base }) => (
  <li className={base ? 'linha-barra com-base' : 'linha-barra'}>
    <span className="lb-nome">{nome}</span>
    <span className="trilho" aria-hidden="true"><span style={{ width: `${parte}%` }} /></span>
    <strong>{valor}</strong>
    {base && <span className="lb-base">{base}</span>}
  </li>
);

export const Carregando = ({ titulo }) => (
  <Pagina titulo={titulo}>
    <div className="bloco" role="status" aria-label="Carregando"><span className="osso" style={{ width: '45%' }} /><span className="osso" /><span className="osso" style={{ width: '80%' }} /></div>
  </Pagina>
);
