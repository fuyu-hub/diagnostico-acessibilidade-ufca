import { useEffect, useMemo, useState } from 'react';
import { comparar, contarMudancas } from '../edicao';
import EditarItem from './EditarItem';
import ListaSecoes from './ListaSecoes';
import Publicar from './Publicar';
import Versoes from './Versoes';
import { useRascunho } from './useRascunho';

const ESTADOS = {
  salvo: 'Rascunho salvo.', salvando: 'Salvando…', pendente: 'Salvando…',
  erro: 'Não foi possível salvar. Verifique a internet.',
};

/** Edição do checklist: tudo acontece em um rascunho, que só chega aos apps ao publicar. */
export default function Checklist({ podeSair }) {
  const r = useRascunho();
  const [tela, setTela] = useState('lista'); // lista | publicar | versoes
  const [itemId, setItemId] = useState(null);
  const [secaoId, setSecaoId] = useState(null);
  const [aviso, setAviso] = useState('');

  const diferencas = useMemo(() => (r.carga && r.conteudo ? comparar(r.carga.publicado, r.conteudo) : null), [r.carga, r.conteudo]);

  useEffect(() => {
    podeSair.current = () => !r.pendente || window.confirm('Há mudanças que ainda não foram salvas. Sair mesmo assim?');
    return () => { podeSair.current = () => true; };
  }, [podeSair, r.pendente]);

  if (r.falha) return <main><p role="alert" className="erro">{r.falha}</p><div className="ferramentas"><button type="button" onClick={r.carregar}>Tentar de novo</button></div></main>;
  if (!r.carga || !r.conteudo) return <main><p role="status">Carregando…</p></main>;

  const mudancas = contarMudancas(diferencas);
  const versao = r.carga.atual ?? '1.0';
  const irPara = destino => { setTela(destino); setItemId(null); setAviso(''); window.scrollTo(0, 0); };

  async function descartar() {
    if (!window.confirm(`Descartar o rascunho e voltar à versão ${versao}? Não é possível desfazer.`)) return;
    try {
      await r.descartar();
      irPara('lista');
      setAviso('Rascunho descartado.');
    } catch {
      setAviso('Não foi possível descartar. Verifique a internet e tente de novo.');
    }
  }

  async function aoPublicar(nova) {
    await r.carregar();
    irPara('lista');
    setAviso(`Versão ${nova} publicada. Os apps a recebem na próxima vez que abrirem com internet.`);
  }

  const item = r.conteudo.itens.find(i => i.id === itemId);

  return (
    <main className="editor">
      <h1>Checklist</h1>
      <p role="status" className={r.estado === 'erro' ? 'erro' : 'apoio'}>
        {aviso || `Versão publicada: ${versao}. ${mudancas === 0 ? 'Nenhuma mudança por publicar.' : `${mudancas} ${mudancas === 1 ? 'mudança' : 'mudanças'} por publicar. ${ESTADOS[r.estado] ?? ''}`}`}
      </p>
      {r.estado === 'conflito' && (
        <div className="atencao" role="alert">
          <p><strong>O rascunho foi alterado em outra aba ou computador.</strong> Para não apagar aquele trabalho, o que você fez desde então não será salvo aqui.</p>
          <button type="button" onClick={r.carregar}>Abrir o rascunho mais recente</button>
        </div>
      )}
      {r.estado === 'erro' && <button type="button" onClick={r.salvar}>Tentar salvar de novo</button>}
      {r.existe && r.carga.base !== versao && (
        <p className="atencao">Este rascunho começou na versão {r.carga.base}, e a publicada agora é a {versao}. Confira a comparação antes de publicar.</p>
      )}

      <div className="ferramentas">
        {tela !== 'lista' || item
          ? <button type="button" onClick={() => irPara('lista')}>← Voltar às perguntas</button>
          : (
            <>
              <button type="button" className="principal" disabled={mudancas === 0 || r.estado === 'conflito'} onClick={() => irPara('publicar')}>Revisar e publicar</button>
              <button type="button" onClick={() => irPara('versoes')}>Versões</button>
              {r.existe && <button type="button" className="perigo" onClick={descartar}>Descartar rascunho</button>}
            </>
          )}
      </div>

      {tela === 'publicar' && <Publicar rascunho={r} diferencas={diferencas} onPublicada={aoPublicar} />}
      {tela === 'versoes' && <Versoes carga={r.carga} temRascunho={r.existe || mudancas > 0} onPublicada={aoPublicar} />}
      {tela === 'lista' && item && (
        <EditarItem
          key={item.id}
          conteudo={r.conteudo}
          item={item}
          publicado={r.carga.publicado.itens.find(i => i.id === item.id)}
          onMudar={r.mudar}
          onAbrir={setItemId}
          onFechar={() => irPara('lista')}
        />
      )}
      {tela === 'lista' && !item && (
        <ListaSecoes conteudo={r.conteudo} secaoId={secaoId} onSecao={setSecaoId} onMudar={r.mudar} onAbrir={id => { setItemId(id); setAviso(''); window.scrollTo(0, 0); }} />
      )}
    </main>
  );
}
