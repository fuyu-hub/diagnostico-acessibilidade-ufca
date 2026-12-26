import { useMemo, useState } from 'react';
import { IconAlertTriangle, IconArchive, IconArrowBackUp, IconCheck, IconHistory, IconPlus, IconSearch } from '@tabler/icons-react';
import { criarSecao, nomeDaSecao, restaurarItem } from '../edicao';
import { desfazer, listarMudancas } from '../historico';
import { normalizar as semAcento, quandoBr } from '../formato';
import { Aviso, Botao, Carregando, Pagina } from '../pecas';
import { ir } from '../rota';
import { useCelular, usePerguntar } from '../uso';
import EditarItem from './EditarItem';
import { LinhaPergunta, ListaSecoes, Secao, useNumeros } from './ListaSecoes';
import Mudancas from './Mudancas';
import Publicar from './Publicar';
import Versoes from './Versoes';

const VOLTA = { para: ['checklist'], nome: 'Checklist' };
const quantas = n => `${n} ${n === 1 ? 'mudança' : 'mudanças'}`;

/** Edição do checklist: tudo acontece em um rascunho, que só chega aos apps ao publicar. */
export default function Checklist({ rascunho: r, partes }) {
  const [tela = '', alvo, extra] = partes;
  const [aviso, setAviso] = useState(null); // { texto, erro, antes, depois }
  const [busca, setBusca] = useState('');
  const [abertos, setAbertos] = useState({});
  const [ordenando, setOrdenando] = useState(null); // código da seção
  const celular = useCelular();
  const perguntar = usePerguntar();
  const mudancas = useMemo(() => (r.carga && r.conteudo ? listarMudancas(r.carga.publicado, r.conteudo) : []), [r.carga, r.conteudo]);
  const vazio = useMemo(() => ({ itens: [] }), []);
  const numeros = useNumeros(r.conteudo ?? vazio);

  if (r.falha) return <Pagina titulo="Checklist"><Aviso tom="verm" icone={IconAlertTriangle} role="alert" acao={<Botao onClick={r.carregar}>Tentar de novo</Botao>}>{r.falha}</Aviso></Pagina>;
  if (!r.carga || !r.conteudo) return <Carregando titulo="Checklist" />;

  const { conteudo } = r;
  const versao = r.carga.atual ?? '1.0';

  // Avisar com a chance de desfazer: vale enquanto nada mais mudar
  const mudarAvisando = (novo, texto) => { setAviso({ texto, antes: conteudo, depois: novo }); r.mudar(novo); };

  function desfazerMudanca(m) {
    const { conteudo: novo, erro } = desfazer(conteudo, r.carga.publicado, m);
    if (erro) setAviso({ texto: erro, erro: true });
    else mudarAvisando(novo, 'Mudança desfeita.');
  }

  async function descartar() {
    const ok = await perguntar({
      titulo: mudancas.length === 1 ? 'Descartar a mudança?' : `Descartar as ${mudancas.length} mudanças?`,
      texto: [`O rascunho volta a ser igual à versão ${versao}, que está nos apps. Não é possível desfazer.`, 'Para voltar atrás em só uma delas, abra a mudança e use “Desfazer esta mudança”.'],
      confirmar: 'Descartar tudo', perigo: true,
    });
    if (!ok) return;
    try {
      await r.descartar();
      setAviso({ texto: 'Rascunho descartado.' });
      ir('checklist');
    } catch {
      setAviso({ texto: 'Não foi possível descartar. Verifique a internet e tente de novo.', erro: true });
    }
  }

  async function aoPublicar(nova) {
    await r.carregar();
    setAviso({ texto: `Versão ${nova} publicada. Os apps recebem a versão nova na próxima vez que abrirem com internet, junto com o seu aviso.` });
    ir('checklist');
  }

  async function novaSecao() {
    const nome = await perguntar({ titulo: 'Nova seção', campo: 'Nome da seção', confirmar: 'Criar seção' });
    if (!nome) return;
    const { conteudo: novo, id } = criarSecao(conteudo, nome);
    r.mudar(novo);
    ir('checklist', 'secao', id);
  }

  const topo = (
    <>
      {r.estado === 'conflito' && (
        <Aviso tom="am" icone={IconAlertTriangle} role="alert" acao={<Botao onClick={r.carregar}>Abrir o mais recente</Botao>}>
          <strong>O rascunho foi alterado em outra aba ou aparelho.</strong> Para não apagar aquele trabalho, o que você fez desde então não foi salvo.
        </Aviso>
      )}
      {r.estado === 'erro' && (
        <Aviso tom="verm" icone={IconAlertTriangle} role="alert" acao={<Botao onClick={r.salvar}>Tentar agora</Botao>}>
          <strong>Não foi possível salvar.</strong> Verifique a internet e não feche esta página: o que você escreveu ainda não foi guardado.
        </Aviso>
      )}
      {r.existe && r.carga.base !== versao && (
        <Aviso tom="am" icone={IconAlertTriangle}><strong>A versão no ar mudou.</strong> Este rascunho começou na {r.carga.base}, e a publicada agora é a {versao}. Confira o que mudou antes de publicar.</Aviso>
      )}
      <div role="status" className={aviso ? undefined : 'so-leitor'}>
        {aviso && (
          <Aviso tom={aviso.erro ? 'verm' : 'verde'} icone={aviso.erro ? IconAlertTriangle : IconCheck}
            acao={aviso.depois && aviso.depois === conteudo && <Botao icone={IconArrowBackUp} onClick={() => { r.mudar(aviso.antes); setAviso(null); }}>Desfazer</Botao>}>{aviso.texto}</Aviso>
        )}
      </div>
    </>
  );
  const estadoDoRascunho = { salvando: 'Salvando…', pendente: 'Salvando…', erro: 'Não salvo', conflito: 'Não salvo' }[r.estado] ?? (r.salvoEm ? `Salvo ${quandoBr(r.salvoEm).replace(/^Hoje, /, '').replace(/^Ontem/, 'ontem')}` : '');

  if (tela === 'publicar') return <Publicar rascunho={r} mudancas={mudancas} topo={topo} onPublicada={aoPublicar} />;
  if (tela === 'versoes') return <Versoes rascunho={r} mudancas={mudancas} aberta={alvo} alvo={extra} topo={topo} onPublicada={aoPublicar} />;
  if (tela === 'mudancas') {
    const acoes = mudancas.length > 0 && (
      <>
        <Botao tipo="perigo" onClick={descartar}>{celular ? 'Descartar' : 'Descartar tudo'}</Botao>
        <Botao tipo="principal" disabled={r.estado === 'conflito'} onClick={() => ir('checklist', 'publicar')}>Revisar e publicar</Botao>
      </>
    );
    return (
      <Mudancas titulo="O que mudou" sub={mudancas.length ? `${quantas(mudancas.length)} desde a versão ${versao}, ainda não ${mudancas.length === 1 ? 'publicada' : 'publicadas'}` : `Igual à versão ${versao}, que está nos apps`} volta={VOLTA}
        antes={r.carga.publicado} depois={conteudo} base={versao} caminho={['checklist', 'mudancas']} alvo={alvo} topo={topo}
        rascunho={{ edicoes: r.edicoes, versoes: r.carga.versoes, desfazer: desfazerMudanca }} acoes={!celular && acoes} rodape={celular && acoes} vazio="Nenhuma mudança por publicar. O que você editar no checklist aparece aqui." />
    );
  }
  if (tela === 'pergunta') {
    const item = conteudo.itens.find(i => i.id === Number(alvo));
    if (!item) return <Pagina titulo="Pergunta não encontrada" volta={VOLTA}>{topo}<p>Ela pode ter sido arquivada ou desfeita.</p></Pagina>;
    return <EditarItem key={item.id} rascunho={r} item={item} aba={extra} topo={topo} estado={estadoDoRascunho} mudanca={mudancas.find(m => m.chave === `item:${item.id}`)} onArquivar={mudarAvisando} onAviso={setAviso} />;
  }
  if (tela === 'arquivadas') {
    return (
      <Pagina titulo="Perguntas arquivadas" sub="Não aparecem em vistorias novas. As antigas continuam com elas." volta={VOLTA}>
        {topo}
        <section className="bloco junto">
          {conteudo.arquivados.length === 0 && <p style={{ padding: '16px 0' }}>Nenhuma pergunta arquivada.</p>}
          <ul className="lista">
            {conteudo.arquivados.map(i => (
              <li key={i.id} className="linha-acao">
                <div><p>{i.pergunta || <em>Sem texto</em>}</p><small>{[nomeDaSecao(conteudo.secoes.find(s => s.id === i.secaoId)) || 'Seção removida', i.subgrupo].join(' › ')}</small></div>
                <Botao icone={IconArrowBackUp} onClick={() => mudarAvisando(restaurarItem(conteudo, i.id), 'Pergunta restaurada, no fim do grupo dela.')}>Restaurar</Botao>
              </li>
            ))}
          </ul>
        </section>
      </Pagina>
    );
  }

  const naSecao = tela === 'secao' ? conteudo.secoes.find(s => s.id === Number(alvo)) : null;
  const secao = naSecao ?? conteudo.secoes[0];
  const abrirSecao = id => { setOrdenando(null); setAviso(null); if (id === null) ir('checklist'); else ir('checklist', 'secao', id); };
  const secaoAberta = (
    <Secao key={secao.id} conteudo={conteudo} secao={secao} mudancas={mudancas} abertos={abertos} onAbertos={setAbertos} ordenando={ordenando === secao.id} comTitulo={!celular}
      onOrdenar={sim => setOrdenando(sim ? secao.id : null)} onMudar={novo => { setAviso(null); r.mudar(novo); }} onSecao={abrirSecao} />
  );
  if (celular && naSecao) {
    const tecnicas = conteudo.itens.filter(i => i.secaoId === secao.id && i.tipo === 'tecnico').length;
    return <Pagina titulo={secao.nome} sub={`${tecnicas} ${tecnicas === 1 ? 'pergunta' : 'perguntas'}${estadoDoRascunho && ` · ${estadoDoRascunho}`}`} volta={VOLTA}>{topo}{secaoAberta}</Pagina>;
  }

  const termo = semAcento(busca.trim());
  const achados = termo ? conteudo.itens.filter(i => semAcento(`${i.pergunta} ${i.dica ?? ''} ${i.comoAveriguar ?? ''} ${i.referencia ?? ''}`).includes(termo)) : null;

  return (
    <Pagina titulo="Checklist" sub={`Versão ${versao} no ar · ${conteudo.secoes.length} seções, ${numeros.size} perguntas`} acoes={(
      <>
        <Botao icone={IconArchive} onClick={() => ir('checklist', 'arquivadas')}>Arquivadas</Botao>
        <Botao icone={IconHistory} onClick={() => ir('checklist', 'versoes')}>Versões</Botao>
      </>
    )}>
      {topo}
      {mudancas.length > 0 ? (
        <section className="rascunho" aria-label="Rascunho">
          <div><strong>{quantas(mudancas.length)} no rascunho</strong><p>{estadoDoRascunho && `${estadoDoRascunho}. `}Os apps continuam com a versão {versao}.</p></div>
          <Botao icone={IconHistory} onClick={() => ir('checklist', 'mudancas')}>Ver o que mudou</Botao>
          <Botao tipo="principal" disabled={r.estado === 'conflito'} onClick={() => ir('checklist', 'publicar')}>Revisar e publicar</Botao>
        </section>
      ) : <p className="apoio">O que você editar fica em um rascunho, salvo sozinho. Os apps só recebem quando você publicar.</p>}

      <div className="busca"><IconSearch size={20} aria-hidden="true" /><input type="search" aria-label="Buscar no checklist" placeholder="Buscar pergunta, dica ou norma" value={busca} onChange={e => setBusca(e.target.value)} /></div>

      {achados ? (
        <section className="bloco" aria-label="Resultado da busca">
          <p role="status" className="apoio">{achados.length} {achados.length === 1 ? 'pergunta encontrada' : 'perguntas encontradas'}</p>
          <ul className="lista">{achados.map(i => <li key={i.id}><LinhaPergunta item={i} numero={numeros.get(i.id)} onAbrir={() => ir('checklist', 'pergunta', i.id)} /></li>)}</ul>
        </section>
      ) : celular ? (
        <>
          <nav className="bloco categorias" aria-label="Seções"><ListaSecoes conteudo={conteudo} mudancas={mudancas} onAbrir={abrirSecao} /></nav>
          <Botao icone={IconPlus} cheio onClick={novaSecao}>Nova seção</Botao>
        </>
      ) : (
        <div className="colunas">
          <nav aria-label="Seções">
            <div className="bloco categorias"><ListaSecoes conteudo={conteudo} mudancas={mudancas} atual={secao.id} onAbrir={abrirSecao} /></div>
            <Botao tipo="texto" icone={IconPlus} onClick={novaSecao}>Nova seção</Botao>
          </nav>
          {secaoAberta}
        </div>
      )}
    </Pagina>
  );
}
