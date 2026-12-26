import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { IconAlertTriangle, IconArchive, IconArrowBackUp, IconChevronDown, IconChevronUp, IconDeviceMobile, IconTrash, IconUpload } from '@tabler/icons-react';
import { arquivarItem, gruposDaSecao, levarItem, mudarItem, nomeDaSecao, substituirItem, triagensDe } from '../edicao';
import { desfazer, historicoDoItem, quandoFoi } from '../historico';
import { quandoBr } from '../formato';
import { Abas, Aviso, Botao, BotaoIcone, Janela, Pagina, Selo } from '../pecas';
import { deOnde, ir, trocar, voltar } from '../rota';
import { useCelular, usePerguntar } from '../uso';
import { Comparacao } from './Diferenca';
import { IMAGENS_DO_APP, descricaoPadrao, enviarArquivo, useImagem } from './imagens';
import { LinhaPergunta, useNumeros } from './ListaSecoes';
import Previa from './Previa';

const TEXTOS = [
  ['comoAveriguar', 'Como verificar', 'O instrumento, onde medir e o valor esperado.', 4],
  ['dica', 'Dica', 'Erros comuns e quando marcar “Não se aplica”.', 3],
  ['referencia', 'Referência da norma', 'Exemplo: NBR 9050:2020 - 6.12.3', 1],
];

/** Todas as perguntas abaixo de uma triagem: escolhê-las como pai faria um círculo. */
function abaixoDe(itens, id, vistos = new Set()) {
  itens.filter(i => triagensDe(i).includes(id) && !vistos.has(i.id)).forEach(i => { vistos.add(i.id); abaixoDe(itens, i.id, vistos); });
  return vistos;
}

function Campo({ rotulo, ajuda, linhas, valor, onMudar }) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      {ajuda && <p className="apoio" id={`${id}a`}>{ajuda}</p>}
      <textarea id={id} aria-describedby={ajuda ? `${id}a` : undefined} rows={linhas} value={valor} onChange={e => onMudar(e.target.value)} />
    </div>
  );
}

function Escolha({ rotulo, children, ...resto }) {
  const id = useId();
  return <div className="campo"><label htmlFor={id}>{rotulo}</label><select id={id} {...resto}>{children}</select></div>;
}

const FEITO = { criada: 'Pergunta criada', alterada: 'Pergunta alterada', retirada: 'Pergunta arquivada' };

function Historico({ rascunho: r, item, mudanca, onDesfazer }) {
  const [abertos, setAbertos] = useState({});
  const versoes = r.carga.versoes;
  const passos = useMemo(() => historicoDoItem(item.id, r.conteudo, r.carga.publicado, versoes, r.carga.atual ?? '1.0'), [item.id, r.conteudo, r.carga, versoes]);
  const conteudoDe = v => versoes.find(x => x.versao === v)?.conteudo;
  return (
    <ol className="linha-tempo">
      {passos.map(p => {
        const chave = p.rascunho ? 'rascunho' : p.versao;
        const aberto = abertos[chave] ?? Boolean(p.rascunho);
        const quando = p.rascunho ? quandoBr(quandoFoi(r.edicoes, `item:${item.id}`)) : quandoBr(p.quando).split(',')[0];
        return (
          <li key={chave}>
            <div><h3>{FEITO[p.tipo]}</h3><p className="apoio">{[quando, p.rascunho ? 'só no rascunho' : p.quando ? `publicada na versão ${p.versao}` : `versão ${p.versao}, que veio com o app`].filter(Boolean).join(' · ')}</p></div>
            {p.tipo === 'alterada' && <Botao tipo="texto" aria-expanded={aberto} onClick={() => setAbertos({ ...abertos, [chave]: !aberto })}>{aberto ? 'Esconder a comparação' : 'Ver como era'}</Botao>}
            {p.tipo === 'alterada' && aberto && <Comparacao m={p.mudanca} antes={p.rascunho ? r.carga.publicado : conteudoDe(p.base)} depois={p.rascunho ? r.conteudo : conteudoDe(p.versao)} base={p.base} />}
            {p.rascunho && p.tipo === 'alterada' && mudanca && <div><Botao icone={IconArrowBackUp} onClick={onDesfazer}>Desfazer esta mudança</Botao></div>}
          </li>
        );
      })}
    </ol>
  );
}

export default function EditarItem({ rascunho: r, item, aba: pedida, topo, estado, mudanca, onArquivar, onAviso }) {
  const { conteudo } = r;
  const publicado = r.carga.publicado.itens.find(i => i.id === item.id);
  const [enviando, setEnviando] = useState(false);
  const [erroImagem, setErroImagem] = useState('');
  const [verCelular, setVerCelular] = useState(false);
  const arquivo = useRef(null);
  const perguntar = usePerguntar();
  const celular = useCelular();
  const numeros = useNumeros(conteudo);
  // O envio da imagem demora: ao terminar, vale o conteúdo de agora, não o de quando começou
  const agora = useRef(conteudo);
  useEffect(() => { agora.current = conteudo; });
  const src = useImagem(item.imagem);
  const triagem = item.tipo === 'triagem';

  // Voltar leva à tela de onde se veio: a seção, a busca, o histórico ou a publicação
  const [origem] = useState(() => { const d = deOnde(); return d?.[0] === 'checklist' && d[1] !== 'pergunta' ? d : null; });
  const volta = origem
    ? { para: origem, nome: { publicar: 'Publicar', mudancas: 'O que mudou', secao: nomeDaSecao(conteudo.secoes.find(s => s.id === Number(origem[2]))) }[origem[1]] || 'Checklist' }
    : { para: ['checklist', 'secao', item.secaoId], nome: nomeDaSecao(conteudo.secoes.find(s => s.id === item.secaoId)) };

  const mudar = campos => { onAviso(null); r.mudar(mudarItem(conteudo, item.id, campos)); };
  const levar = (secaoId, grupo) => { onAviso(null); r.mudar(levarItem(conteudo, item.id, secaoId, grupo)); };
  const proibidas = triagem ? abaixoDe(conteudo.itens, item.id) : new Set();
  const pais = triagensDe(item);
  const candidatas = conteudo.itens.filter(i => i.tipo === 'triagem' && i.id !== item.id && !proibidas.has(i.id) && !pais.includes(i.id));
  const controladas = conteudo.itens.filter(i => triagensDe(i).includes(item.id));
  const mudouPergunta = publicado && publicado.pergunta !== item.pergunta;

  const abasDaTela = [['textos', triagem ? 'Texto' : 'Textos'], ['lugar', 'Lugar'], ...(triagem ? [] : [['imagem', 'Imagem']]), ['historico', 'Histórico']];
  const aba = abasDaTela.some(([a]) => a === pedida) ? pedida : 'textos';
  const abrirAba = a => trocar('checklist', 'pergunta', item.id, ...(a === 'textos' ? [] : [a]));
  const posicao = conteudo.itens.indexOf(item);
  const vizinha = passo => conteudo.itens[posicao + passo];

  async function arquivar() {
    const solta = triagem && controladas.length > 0 ? ` ${controladas.length === 1 ? 'A pergunta que ela controla passa' : `As ${controladas.length} perguntas que ela controla passam`} a aparecer sempre.` : '';
    const ok = await perguntar({ titulo: triagem ? 'Arquivar esta triagem?' : 'Arquivar esta pergunta?', texto: `Ela sai das vistorias novas e pode ser restaurada.${solta}`, confirmar: 'Arquivar' });
    if (!ok) return;
    onArquivar(arquivarItem(conteudo, item.id), triagem ? 'Triagem arquivada.' : 'Pergunta arquivada.');
    voltar(...volta.para);
  }

  function separar() {
    const { conteudo: novo, id } = substituirItem(conteudo, item.id, publicado);
    onArquivar(novo, 'Pergunta nova criada no mesmo lugar. A antiga foi arquivada como era.');
    trocar('checklist', 'pergunta', id);
  }

  function desfazerEsta() {
    const { conteudo: novo, erro } = desfazer(conteudo, r.carga.publicado, mudanca);
    if (erro) onAviso({ texto: erro, erro: true });
    else onArquivar(novo, 'Mudança desfeita.');
  }

  async function aoEscolherArquivo(e) {
    const escolhido = e.target.files?.[0];
    e.target.value = '';
    if (!escolhido) return;
    setEnviando(true);
    setErroImagem('');
    try {
      const imagem = await enviarArquivo(escolhido);
      r.mudar(mudarItem(agora.current, item.id, { imagem, descricaoImagem: '' }));
    } catch (err) {
      setErroImagem(err.message?.startsWith('Missing') ? 'O servidor recusou a imagem.' : err.message || 'Não foi possível enviar a imagem.');
    } finally {
      setEnviando(false);
    }
  }

  const textos = (
    <>
      <Campo rotulo={triagem ? 'Texto da triagem' : 'Texto da pergunta'} linhas={3} valor={item.pergunta} onMudar={v => mudar({ pergunta: v })} />
      {mudouPergunta && (
        <Aviso tom="am" icone={IconAlertTriangle} acao={<Botao onClick={separar}>Criar pergunta nova</Botao>}>
          <strong>Ela ainda pergunta a mesma coisa?</strong> Se o sentido mudou, crie uma pergunta nova. Assim a análise não mistura respostas diferentes.
        </Aviso>
      )}
      {!triagem && TEXTOS.map(([campo, rotulo, ajuda, linhas]) => (
        <Campo key={campo} rotulo={rotulo} ajuda={ajuda} linhas={linhas} valor={item[campo] ?? ''} onMudar={v => mudar({ [campo]: v || null })} />
      ))}
      {triagem && (
        <section className="bloco">
          <div><h2>Controla {controladas.length} {controladas.length === 1 ? 'pergunta' : 'perguntas'}</h2><p className="apoio">{controladas.length ? 'Quando a resposta é “Não”, elas viram “Não se aplica” sozinhas.' : 'Abra a pergunta que ela deve controlar e, em “Lugar”, escolha esta triagem.'}</p></div>
          {controladas.length > 0 && <ul className="lista">{controladas.map(i => <li key={i.id}><LinhaPergunta item={i} numero={numeros.get(i.id)} onAbrir={() => ir('checklist', 'pergunta', i.id)} /></li>)}</ul>}
        </section>
      )}
    </>
  );

  const lugar = (
    <>
      <section className="bloco">
        <h2>Onde ela fica</h2>
        <Escolha rotulo="Seção" value={item.secaoId} onChange={e => { const s = Number(e.target.value); levar(s, gruposDaSecao(conteudo, s)[0] ?? item.subgrupo); }}>
          {conteudo.secoes.map(s => <option key={s.id} value={s.id}>{nomeDaSecao(s)}</option>)}
        </Escolha>
        <Escolha rotulo="Grupo" value={item.subgrupo} onChange={e => levar(item.secaoId, e.target.value)}>
          {gruposDaSecao(conteudo, item.secaoId).map(g => <option key={g}>{g}</option>)}
        </Escolha>
      </section>
      <section className="bloco">
        <h2>Quando ela aparece</h2>
        {pais.length === 0
          ? <p>Sempre. Nenhuma triagem a controla.</p>
          : <p>{pais.length === 1 ? 'Só se a resposta desta triagem for “Sim”. Se for “Não”, vira “Não se aplica”.' : 'Se a resposta de pelo menos uma destas triagens for “Sim”. Se todas forem “Não”, vira “Não se aplica”.'}</p>}
        {pais.length > 0 && (
          <ul className="lista">
            {pais.map(id => (
              <li key={id} className="linha-acao"><div>{conteudo.itens.find(i => i.id === id)?.pergunta}</div><Botao onClick={() => mudar({ dependeDe: pais.filter(p => p !== id) })}>Retirar</Botao></li>
            ))}
          </ul>
        )}
        <Escolha rotulo={pais.length ? 'Acrescentar outra triagem' : 'Escolher uma triagem'} value="" disabled={!candidatas.length} onChange={e => mudar({ dependeDe: [...pais, Number(e.target.value)] })}>
          <option value="" disabled>{candidatas.length ? 'Escolha…' : 'Nenhuma disponível'}</option>
          {conteudo.secoes.map(s => {
            const opcoes = candidatas.filter(c => c.secaoId === s.id);
            return opcoes.length > 0 && <optgroup key={s.id} label={s.nome}>{opcoes.map(o => <option key={o.id} value={o.id}>{o.pergunta || 'Sem texto'}</option>)}</optgroup>;
          })}
        </Escolha>
      </section>
    </>
  );

  const imagem = (
    <>
      {item.imagem ? (src ? <img className="miniatura" src={src} alt={item.descricaoImagem || descricaoPadrao(item.imagem)} /> : <p className="apoio">Carregando a imagem…</p>) : <p>Esta pergunta não tem imagem.</p>}
      <div className="linha-botoes">
        <Botao icone={IconUpload} disabled={enviando} onClick={() => arquivo.current.click()}>{enviando ? 'Enviando…' : item.imagem ? 'Enviar outra' : 'Enviar uma imagem'}</Botao>
        {item.imagem && <Botao tipo="perigo" icone={IconTrash} onClick={() => mudar({ imagem: null, descricaoImagem: undefined })}>Retirar</Botao>}
        <input ref={arquivo} type="file" accept=".svg,.png,.jpg,.jpeg,.webp" hidden onChange={aoEscolherArquivo} />
      </div>
      <p role="alert" className="erro">{erroImagem}</p>
      <Escolha rotulo="Usar uma que já está no app" value={IMAGENS_DO_APP.includes(item.imagem) ? item.imagem : ''} onChange={e => mudar({ imagem: e.target.value, descricaoImagem: undefined })}>
        <option value="" disabled>Escolha…</option>
        {IMAGENS_DO_APP.map(n => <option key={n} value={n}>{n.replace('.svg', '').replaceAll('_', ' ')}</option>)}
      </Escolha>
      {item.imagem && <Campo rotulo="Descrição para quem não vê a imagem" linhas={4} valor={item.descricaoImagem ?? descricaoPadrao(item.imagem)} onMudar={v => mudar({ descricaoImagem: v })} />}
      <Aviso tom="am" icone={IconAlertTriangle}>Confira cada medida do desenho com a norma antes de publicar.</Aviso>
    </>
  );

  const corpo = { textos, lugar, imagem, historico: <Historico rascunho={r} item={item} mudanca={mudanca} onDesfazer={desfazerEsta} /> }[aba];
  const botaoArquivar = <Botao icone={IconArchive} onClick={arquivar}>Arquivar</Botao>;
  const concluir = <Botao tipo="principal" onClick={() => voltar(...volta.para)}>Concluir</Botao>;

  return (
    <Pagina titulo={triagem ? 'Triagem' : `Pergunta ${numeros.get(item.id)}`} volta={volta}
      sub={<>{mudanca && <Selo tom={mudanca.tipo === 'criada' ? 'verde' : 'azul'}>{mudanca.tipo === 'criada' ? 'Nova' : 'Alterada'}</Selo>}{estado && <span role="status">{estado === 'Salvando…' || estado === 'Não salvo' ? estado : `Rascunho ${estado.charAt(0).toLowerCase()}${estado.slice(1)}`}</span>}</>}
      acoes={celular ? <Botao icone={IconDeviceMobile} onClick={() => setVerCelular(true)}>Ver no celular</Botao> : (
        <>
          <BotaoIcone nome="Pergunta anterior" icone={IconChevronUp} disabled={!vizinha(-1)} onClick={() => trocar('checklist', 'pergunta', vizinha(-1).id)} />
          <BotaoIcone nome="Próxima pergunta" icone={IconChevronDown} disabled={!vizinha(1)} onClick={() => trocar('checklist', 'pergunta', vizinha(1).id)} />
          {botaoArquivar}{concluir}
        </>
      )}
      rodape={celular && <>{botaoArquivar}{concluir}</>}
    >
      {topo}
      <Abas rotulo="Partes da pergunta" opcoes={abasDaTela} valor={aba} onMudar={abrirAba} />
      {celular || aba === 'historico' ? <div className="campos">{corpo}</div> : (
        <div className="edicao">
          <div className="campos">{corpo}</div>
          <aside aria-label="Como aparece no celular"><h3>Como aparece no celular</h3><Previa conteudo={conteudo} item={item} src={src} /></aside>
        </div>
      )}
      {verCelular && <Janela titulo="Como aparece no celular" onFechar={() => setVerCelular(false)}><Previa conteudo={conteudo} item={item} src={src} /></Janela>}
    </Pagina>
  );
}
