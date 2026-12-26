import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { nivelNoHistorico } from '../utilitarios/navegacao';
import {
  IconRefresh, IconCopy, IconShare, IconCloudCheck, IconCloudUpload, IconWifiOff, IconAlertTriangle,
  IconPhotoUp, IconPhotoDown, IconLock, IconUserPlus, IconChevronRight,
} from '@tabler/icons-react';
import { listarDivergencias } from '../dados/mescla';
import { contarPorPessoa, fotosFaltando, linkDoGrupo } from '../dados/sincronizacao';
import { checklistDaVistoria } from '../dados/checklist';
import { useNavegacao } from '../utilitarios/navegacao';
import { useVistoria } from '../contexto/VistoriaContext';
import { useNotificacao } from '../contexto/NotificacaoContext';
import { nuvemDisponivel } from '../dados/nuvem';
import FolhaInferior from './FolhaInferior';
import styles from './AbaGrupo.module.css';

function tempoRelativo(iso) {
  if (!iso) return 'ainda não sincronizou';
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  return new Date(iso).toLocaleDateString('pt-BR');
}

const iniciais = nome => {
  const partes = String(nome || '?').trim().split(/\s+/);
  return (partes[0][0] + (partes.length > 1 ? partes.at(-1)[0] : '')).toUpperCase();
};

const listarNomes = nomes => new Intl.ListFormat('pt-BR').format(nomes);

/** Ladrilho de alerta da marca: aqui marca só o que pede atenção. */
function LadrilhoAlerta() {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" className={styles.ladrilho} aria-hidden="true">
      <rect width="40" height="40" rx="8" fill="#FFDF00" />
      {[11, 20, 29].flatMap(x => [11, 20, 29].map(y => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.2" fill="#9A7400" />))}
    </svg>
  );
}

function lerEstado(estado, fechado, sozinho, souResponsavel) {
  if (!estado) return { Icone: IconRefresh, titulo: 'Conectando ao grupo…' };
  if (estado.apagado) {
    return {
      Icone: IconLock,
      titulo: 'Grupo encerrado',
      texto: 'Ficou muito tempo parado e foi apagado do servidor. Suas respostas continuam neste aparelho.',
    };
  }
  if (fechado && souResponsavel) {
    return {
      Icone: IconLock,
      titulo: 'Grupo fechado',
      texto: 'Os outros não enviam mais respostas. Você ainda pode completar a vistoria neste aparelho.',
    };
  }
  if (fechado) {
    const n = estado.retidas;
    return {
      Icone: IconLock,
      titulo: 'Grupo fechado',
      texto: n > 0
        ? `${n === 1 ? '1 resposta sua está' : `${n} respostas suas estão`} só neste aparelho e ${n === 1 ? 'segue' : 'seguem'} se o grupo for reaberto.`
        : 'O que mudar agora fica só neste aparelho, e o link não aceita mais ninguém.',
      tom: n > 0 ? 'alerta' : '',
    };
  }
  if (estado.erro) {
    return { Icone: IconAlertTriangle, titulo: 'Não foi possível sincronizar', texto: 'Suas respostas estão salvas neste aparelho.', tom: 'alerta' };
  }
  if (estado.semInternet) {
    return { Icone: IconWifiOff, titulo: 'Sem internet', texto: 'Suas respostas estão salvas neste aparelho e seguem quando a conexão voltar.', tom: 'alerta' };
  }
  if (estado.pendente) return { Icone: IconCloudUpload, titulo: 'Enviando suas alterações…' };
  if (sozinho) return { Icone: IconCloudCheck, titulo: 'Grupo criado', texto: 'Falta chamar a equipe.', tom: 'ok' };
  const hora = estado.ultimaSincronizacao
    ? new Date(estado.ultimaSincronizacao).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : null;
  return { Icone: IconCloudCheck, titulo: hora ? `Sincronizado às ${hora}` : 'Sincronizado', tom: 'ok' };
}

/** QR code do link, para quem está perto entrar apontando a câmera. */
function QrDoLink({ link, mostrarLink }) {
  const [imagem, setImagem] = useState('');

  useEffect(() => {
    let ativo = true;
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(link, { margin: 2, width: 480, color: { dark: '#000000', light: '#ffffff' } }))
      .then(url => { if (ativo) setImagem(url); })
      .catch(err => console.warn('Não foi possível gerar o QR code:', err));
    return () => { ativo = false; };
  }, [link]);

  return (
    <>
    <figure className={styles.qr}>
      {imagem
        ? <img src={imagem} alt="QR code com o link da vistoria" width={240} height={240} />
        : <span className={styles.texto} aria-busy="true">Gerando QR code…</span>}
      <figcaption className={styles.texto}>Aponte a câmera ou use <strong>Ler QR</strong> na tela inicial.</figcaption>
    </figure>
    {mostrarLink && (
      <div className={styles.formulario}>
        <label htmlFor="grupo-link" className={styles.rotulo}>Link da vistoria</label>
        <input id="grupo-link" type="text" readOnly value={link} onFocus={e => e.target.select()} />
      </div>
    )}
    </>
  );
}

/** Aba "Grupo" do painel da vistoria: andamento da equipe, pendências, convite, fotos e fechamento. */
export default function AbaGrupo({ vistoria, aoTrocarAba }) {
  const {
    compartilharVistoria, sincronizarGrupo, estadoGrupos,
    mudarStatusDoGrupo, exportarFotosDoGrupo, importarFotosDoGrupo,
  } = useVistoria();
  const { mostrarToast } = useNotificacao();
  const { navegar } = useNavegacao();
  const arquivoFotosRef = useRef(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [nome, setNome] = useState(vistoria.avaliadores?.[0] || '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [copiaFalhou, setCopiaFalhou] = useState(false);
  const [folha, setFolha] = useState(null); // 'convidar' | 'fechar'
  const automatico = useRef(false);

  async function criarLink(nomeEscolhido) {
    if (!nomeEscolhido.trim()) {
      setErro('Informe seu nome, para o grupo saber quem respondeu.');
      return;
    }
    setOcupado(true);
    setErro('');
    try {
      await compartilharVistoria(vistoria, nomeEscolhido);
      mostrarToast('Vistoria compartilhada. Envie o link ou mostre o QR code.', 'sucesso');
    } catch (err) {
      setErro(err.message || 'Não foi possível compartilhar agora.');
    } finally {
      setOcupado(false);
    }
  }

  // Vindo da criação com "Preencher em grupo": cria o link sem pedir outro clique
  useEffect(() => {
    if (searchParams.get('compartilhar') !== '1' || automatico.current) return;
    automatico.current = true;
    setSearchParams({ aba: 'grupo' }, { replace: true, state: { nivel: nivelNoHistorico() } });
    if (!vistoria.grupo && nuvemDisponivel()) criarLink(vistoria.avaliadores?.[0] || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!nuvemDisponivel()) {
    return (
      <section className={styles.cartao}>
        <h3 className={styles.titulo}>Vistoria em grupo</h3>
        <p className={styles.texto}>O servidor não está configurado nesta versão do app.</p>
      </section>
    );
  }

  function compartilhar(e) {
    e.preventDefault();
    criarLink(nome);
  }

  if (!vistoria.grupo) {
    return (
      <section className={styles.painel} aria-labelledby="grupo-titulo">
        <div>
          <h3 id="grupo-titulo" className={styles.chamada}>Preencha com a sua equipe</h3>
          <p className={styles.texto}>Cada pessoa responde no próprio celular, e as respostas se juntam quando há internet.</p>
        </div>
        <form id="form-grupo" onSubmit={compartilhar} className={styles.formulario} noValidate>
          <label htmlFor="grupo-nome" className={styles.rotulo}>Seu nome</label>
          <input
            id="grupo-nome"
            type="text"
            value={nome}
            maxLength={60}
            autoComplete="name"
            onChange={e => { setNome(e.target.value); setErro(''); }}
            aria-describedby={erro ? 'grupo-erro grupo-nome-nota' : 'grupo-nome-nota'}
            aria-invalid={Boolean(erro)}
          />
          {erro && <p id="grupo-erro" className={styles.erro} role="alert">{erro}</p>}
          <p id="grupo-nome-nota" className={styles.nota}>O grupo vê seu nome ao lado das suas respostas.</p>
        </form>
        <p className={`${styles.texto} ${styles.separado}`}>
          As fotos não vão para a internet: ficam no aparelho de quem tirou, e você junta no fim. Quem receber o
          link pode ver e editar esta vistoria, então envie só para a equipe.
        </p>
        <div className={styles.barra}>
          <button type="submit" form="form-grupo" className="btn-nav primario" disabled={ocupado}>
            <IconUserPlus size={22} aria-hidden="true" /> {ocupado ? 'Criando…' : 'Criar grupo'}
          </button>
        </div>
      </section>
    );
  }

  const estado = estadoGrupos?.[vistoria.vistoriaId];
  const link = linkDoGrupo(vistoria.grupo.codigo);
  const concluida = estado?.status ? estado.status === 'concluida' : Boolean(vistoria.grupo.fechado);
  // Quem saiu some da lista, mas as respostas que deu continuam no grupo
  const participantes = (estado?.participantes || []).filter(p => !p.saiu);
  const divergencias = listarDivergencias(vistoria.dadosVistoria);
  const faltando = fotosFaltando(vistoria.dadosVistoria, participantes);
  const { ITENS_TECNICOS, ITENS_POR_ID, resumoProgresso, rotuloItem } = checklistDaVistoria(vistoria);
  const semResposta = ITENS_TECNICOS.filter(i => !vistoria.respostas?.[i.id]?.valor).length;
  const atrasados = participantes.filter(p => !p.voce && (!p.ultimaSincronizacao
    || Date.now() - Date.parse(p.ultimaSincronizacao) > 15 * 60000));
  // Ninguém entrou ainda: o convite fica aberto. Se alguém já entrou e saiu, vale a tela normal
  const sozinho = !concluida && vistoria.grupo.papel === 'responsavel' && estado?.participantes?.length === 1;
  const contagem = contarPorPessoa(vistoria.dadosVistoria, ITENS_TECNICOS, participantes);
  const { proximoIndice } = resumoProgresso(vistoria.respostas || {});
  // A cor segue a ordem do servidor, igual em todos os aparelhos; na lista, você vem primeiro
  const equipe = participantes
    .map((p, i) => ({ ...p, cor: styles[`pessoa${i % 4}`], respostas: contagem.porAutor[p.autor] || 0 }))
    .sort((a, b) => Number(b.voce) - Number(a.voce));
  const nomeItem = id => rotuloItem(ITENS_POR_ID[id]);
  const souResponsavel = vistoria.grupo.papel === 'responsavel';

  async function enviarFotos() {
    try {
      const r = await exportarFotosDoGrupo(vistoria.vistoriaId);
      if (!r.cancelado) mostrarToast(`${r.total} foto(s) prontas para enviar`, 'sucesso');
    } catch (err) {
      mostrarToast(err.message || 'Não foi possível preparar as fotos.', 'erro');
    }
  }

  async function receberFotos(e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    try {
      const resultado = importarFotosDoGrupo(JSON.parse(await arquivo.text()));
      if (!resultado) {
        mostrarToast('Este arquivo não é um pacote de fotos de vistoria.', 'erro');
        return;
      }
      if (resultado.vistoriaId !== vistoria.vistoriaId) {
        mostrarToast('Estas fotos são de outra vistoria. Elas foram adicionadas a ela.', 'info');
        return;
      }
      mostrarToast(resultado.adicionadas > 0
        ? `${resultado.adicionadas} foto(s)${resultado.enviadoPor ? ` de ${resultado.enviadoPor}` : ''} adicionada(s)`
        : 'Essas fotos já estavam neste aparelho', 'sucesso');
    } catch (err) {
      mostrarToast(err.message || 'Não foi possível ler o arquivo.', 'erro');
    }
  }

  async function fechar() {
    setFolha(null);
    setOcupado(true);
    try {
      await sincronizarGrupo(vistoria.vistoriaId).catch(() => {});
      await mudarStatusDoGrupo(vistoria.vistoriaId, 'concluida');
      mostrarToast('Grupo fechado', 'sucesso');
    } catch (err) {
      mostrarToast(err.message || 'Não foi possível fechar agora.', 'erro');
    } finally {
      setOcupado(false);
    }
  }

  async function reabrir() {
    setOcupado(true);
    try {
      await mudarStatusDoGrupo(vistoria.vistoriaId, 'aberta');
      mostrarToast('Grupo reaberto', 'sucesso');
    } catch (err) {
      mostrarToast(err.message || 'Não foi possível reabrir agora.', 'erro');
    } finally {
      setOcupado(false);
    }
  }

  async function sincronizar() {
    setOcupado(true);
    try {
      await sincronizarGrupo(vistoria.vistoriaId);
      mostrarToast('Vistoria sincronizada', 'sucesso');
    } catch (err) {
      mostrarToast(err.message || 'Não foi possível sincronizar agora.', 'erro');
    } finally {
      setOcupado(false);
    }
  }

  async function convidar() {
    const dados = { title: `Vistoria: ${vistoria.nome}`, text: 'Entre na vistoria em grupo pelo link:', url: link };
    try {
      if (navigator.share) {
        await navigator.share(dados);
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    copiar();
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      mostrarToast('Link copiado', 'sucesso');
    } catch {
      setCopiaFalhou(true);
      mostrarToast('Não foi possível copiar. Selecione o link abaixo do QR code.', 'erro');
    }
  }

  function continuar() {
    navegar(proximoIndice >= 0 ? `/checklist/${vistoria.id}/item/${proximoIndice + 1}` : `/checklist/${vistoria.id}/resultado`);
  }

  function verDivergencias() {
    setFolha(null);
    navegar(`/checklist/${vistoria.id}/divergencias`);
  }

  const temPendencia = semResposta + divergencias.length + faltando.length + atrasados.length > 0;
  const { Icone, titulo, texto, tom } = lerEstado(estado, concluida, sozinho, souResponsavel);
  const itensComDivergencia = divergencias.length === 1 ? '1 divergência' : `${divergencias.length} divergências`;
  const itensComFoto = faltando.length === 1 ? 'Falta a foto de 1 item' : `Faltam fotos de ${faltando.length} itens`;
  const ondeEstaoAsFotos = `${faltando.slice(0, 3).map(f => `${nomeItem(f.itemId)} (${f.nomes.join(', ')})`).join('; ')}${faltando.length > 3 ? ` e mais ${faltando.length - 3}` : ''}`;

  const botoesConvite = (
    <>
      <button type="button" className="btn-nav" onClick={copiar}><IconCopy size={20} aria-hidden="true" /> Copiar link</button>
      <button type="button" className="btn-nav primario" onClick={convidar}><IconShare size={20} aria-hidden="true" /> Compartilhar</button>
    </>
  );

  return (
    <section className={styles.painel} aria-label="Vistoria em grupo">
      <div className={styles.linhaEstado}>
        <div role="status" aria-live="polite" className={styles.situacao}>
          <Icone size={26} aria-hidden="true" className={tom ? styles[`icone_${tom}`] : undefined} />
          <p><strong>{titulo}</strong>{texto && <span>{texto}</span>}</p>
        </div>
        {!concluida && (
          <button type="button" className={styles.btnIcone} onClick={sincronizar} disabled={ocupado} aria-label="Sincronizar agora" title="Sincronizar agora">
            <IconRefresh size={22} aria-hidden="true" />
          </button>
        )}
      </div>

      {(divergencias.length > 0 || faltando.length > 0) && (
        <ul className={styles.atencao} aria-label="Precisa de atenção">
          {divergencias.length > 0 && (
            <li>
              <button type="button" onClick={verDivergencias}>
                <LadrilhoAlerta />
                <span>
                  <strong>{itensComDivergencia} {souResponsavel ? 'para decidir' : 'em aberto'}</strong>
                  {souResponsavel ? 'Há respostas diferentes para o mesmo item' : 'Quem criou o grupo vai decidir'}
                </span>
                <IconChevronRight size={20} aria-hidden="true" />
              </button>
            </li>
          )}
          {faltando.length > 0 && (
            <li>
              <LadrilhoAlerta />
              <span><strong>{itensComFoto}</strong>{ondeEstaoAsFotos}</span>
            </li>
          )}
        </ul>
      )}

      {sozinho && <QrDoLink link={link} mostrarLink={copiaFalhou} />}

      <section className={styles.bloco} aria-labelledby="grupo-equipe">
        <div className={styles.equipeTopo}>
          <h3 id="grupo-equipe" className={styles.subtitulo}>Equipe</h3>
          <p><strong>{contagem.total}</strong> de {ITENS_TECNICOS.length} itens</p>
        </div>
        <div className={styles.andamento} aria-hidden="true">
          {equipe.filter(p => p.respostas > 0).map(p => <span key={p.uid} className={p.cor} style={{ flexGrow: p.respostas }} />)}
          {contagem.outras > 0 && <span className={styles.pessoaOutras} style={{ flexGrow: contagem.outras }} />}
          {contagem.total < ITENS_TECNICOS.length && <span style={{ flexGrow: ITENS_TECNICOS.length - contagem.total }} />}
        </div>
        <ul className={styles.equipe}>
          {equipe.map(p => (
            <li key={p.uid}>
              <span className={`${styles.iniciais} ${p.cor}`} aria-hidden="true">{iniciais(p.nome)}</span>
              <span className={styles.pessoa}>
                <strong>{p.nome}{p.voce ? ' (você)' : ''}</strong>
                {p.uid === estado?.criadoPor ? 'Responsável, ' : ''}{tempoRelativo(p.ultimaSincronizacao)}
              </span>
              <span className={styles.quantas}><strong>{p.respostas}</strong> {p.respostas === 1 ? 'resposta' : 'respostas'}</span>
            </li>
          ))}
          {equipe.length > 0 && contagem.outras > 0 && (
            <li>
              <span className={`${styles.iniciais} ${styles.pessoaOutras}`} aria-hidden="true">+</span>
              <span className={styles.pessoa}><strong>Outras respostas</strong>De quem já saiu ou de antes do grupo</span>
              <span className={styles.quantas}><strong>{contagem.outras}</strong> {contagem.outras === 1 ? 'resposta' : 'respostas'}</span>
            </li>
          )}
        </ul>
      </section>

      {!sozinho && (
        <section className={`${styles.bloco} ${styles.separado}`} aria-labelledby="grupo-fotos">
          <h3 id="grupo-fotos" className={styles.subtitulo}>Fotos</h3>
          <p className={styles.texto}>
            {faltando.length === 0 && participantes.length > 1 && 'Todas as fotos do grupo estão neste aparelho. '}
            Elas não vão para a internet. Junte todas no aparelho de quem vai gerar o relatório: envie o arquivo por
            WhatsApp (como documento), Drive ou proximidade.
          </p>
          <div className={styles.acoes}>
            <button type="button" className="btn-nav" onClick={enviarFotos} aria-label="Enviar minhas fotos"><IconPhotoUp size={20} aria-hidden="true" /> Enviar</button>
            <button type="button" className="btn-nav" onClick={() => arquivoFotosRef.current?.click()} aria-label="Receber fotos"><IconPhotoDown size={20} aria-hidden="true" /> Receber</button>
          </div>
          <input ref={arquivoFotosRef} type="file" accept=".json,application/json" hidden onChange={receberFotos} aria-hidden="true" tabIndex={-1} />
        </section>
      )}

      <div className={styles.barra}>
        {concluida ? (
          <>
            {souResponsavel && !estado?.apagado && <button type="button" className="btn-nav" onClick={reabrir} disabled={ocupado}>Reabrir</button>}
            {souResponsavel && proximoIndice >= 0
              ? <button type="button" className="btn-nav primario" onClick={continuar}>Continuar vistoria</button>
              : <button type="button" className="btn-nav primario" onClick={() => aoTrocarAba('relatorios')}>Gerar relatório</button>}
          </>
        ) : sozinho ? botoesConvite : souResponsavel ? (
          <>
            <button type="button" className="btn-nav" onClick={() => setFolha('fechar')} disabled={ocupado}><IconLock size={20} aria-hidden="true" /> Fechar grupo</button>
            <button type="button" className="btn-nav primario" onClick={() => setFolha('convidar')}><IconUserPlus size={20} aria-hidden="true" /> Convidar</button>
          </>
        ) : (
          <>
            <button type="button" className="btn-nav" onClick={() => setFolha('convidar')}>Convidar</button>
            <button type="button" className="btn-nav primario" onClick={continuar}>{proximoIndice >= 0 ? 'Continuar vistoria' : 'Ver resultado'}</button>
          </>
        )}
      </div>

      <FolhaInferior aberto={folha === 'convidar'} titulo="Convidar" onFechar={() => setFolha(null)} rodape={botoesConvite}>
        <QrDoLink link={link} mostrarLink={copiaFalhou} />
        <p className={`${styles.nota} ${styles.centro}`}>Quem tem o link pode ver e editar. Envie só para a equipe.</p>
      </FolhaInferior>

      <FolhaInferior
        aberto={folha === 'fechar'}
        titulo="Fechar o grupo?"
        onFechar={() => setFolha(null)}
        rodape={(
          <>
            <button type="button" className={`btn-nav ${styles.btnFolha}`} onClick={() => setFolha(null)}>Voltar</button>
            <button type="button" className={`btn-nav primario ${styles.btnFolha}`} onClick={fechar}>{temPendencia ? 'Fechar mesmo assim' : 'Fechar o grupo'}</button>
          </>
        )}
      >
        <p className={styles.texto}>Os outros não enviam mais respostas, e ninguém novo entra. Você pode reabrir quando quiser.</p>
        {semResposta > 0 && (
          <p className={styles.texto}>Fechar o grupo não conclui a vistoria: ela só é enviada à equipe quando todos os itens tiverem resposta. Você pode completá-la neste aparelho.</p>
        )}
        {temPendencia && (
          <>
            <h3 className={styles.subtitulo}>Ainda falta</h3>
            <ul className={styles.pendencias}>
              {semResposta > 0 && <li><LadrilhoAlerta /><span><strong>{semResposta === 1 ? '1 item' : `${semResposta} itens`}</strong> sem resposta</span></li>}
              {divergencias.length > 0 && (
                <li>
                  <LadrilhoAlerta /><span><strong>{itensComDivergencia}</strong> para decidir</span>
                  <button type="button" className={styles.btnTexto} onClick={verDivergencias}>Decidir</button>
                </li>
              )}
              {faltando.length > 0 && <li><LadrilhoAlerta /><span><strong>{itensComFoto}</strong>, em outro aparelho</span></li>}
              {atrasados.length > 0 && <li><LadrilhoAlerta /><span><strong>{listarNomes(atrasados.map(p => p.nome))}</strong> sem sincronizar há mais de 15 minutos</span></li>}
            </ul>
          </>
        )}
      </FolhaInferior>
    </section>
  );
}
