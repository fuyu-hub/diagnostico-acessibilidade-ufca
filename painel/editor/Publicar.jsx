import { useMemo, useState } from 'react';
import { IconAlertTriangle, IconPencil } from '@tabler/icons-react';
import { comparar, problemasComAlvo, proximaVersao, resumoSugerido } from '../edicao';
import { Aviso, Botao, Marcar, Pagina } from '../pecas';
import { ir } from '../rota';
import { useCelular } from '../uso';
import { descricaoPadrao } from './imagens';
import { mensagemDeFalha, publicarConteudo } from './publicacao';

const CONTAS = [['alterada', 'alterada', 'alteradas'], ['criada', 'criada', 'criadas'], ['retirada', 'retirada', 'retiradas'], ['secao', 'seção ou grupo', 'seções e grupos'], ['ordem', 'ordem', 'ordens']];

export default function Publicar({ rascunho, mudancas, topo, onPublicada }) {
  const { carga, conteudo, salvar, estado } = rascunho;
  const problemas = useMemo(() => problemasComAlvo(conteudo, descricaoPadrao), [conteudo]);
  const [resumo, setResumo] = useState(() => resumoSugerido(comparar(carga.publicado, conteudo), conteudo));
  const [conferi, setConferi] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const celular = useCelular();
  const versao = proximaVersao(carga.versoes.map(v => v.versao));

  async function publicar() {
    setOcupado(true);
    setErro('');
    try {
      // O rascunho salvo primeiro: se outra aba o mudou, a publicação para aqui
      if (!(await salvar())) throw new Error();
      await onPublicada(await publicarConteudo({ conteudo, resumo, carga, apagarRascunho: true }));
    } catch (err) {
      setErro(mensagemDeFalha(err));
      setOcupado(false);
    }
  }

  const impedido = ocupado || !conferi || !resumo.trim() || problemas.length > 0 || mudancas.length === 0 || estado === 'conflito';
  const botao = <Botao tipo="principal" disabled={impedido} onClick={publicar}>{ocupado ? 'Publicando…' : `Publicar versão ${versao}`}</Botao>;

  return (
    <Pagina titulo={`Publicar a versão ${versao}`} sub="Vale para as vistorias novas. As já começadas continuam como estão." volta={{ para: ['checklist'], nome: 'Checklist' }} rodape={botao}>
      {topo}
      {problemas.length > 0 && (
        <section className="bloco corrigir">
          <h2><IconAlertTriangle size={24} aria-hidden="true" />Corrija {problemas.length === 1 ? '1 ponto' : `${problemas.length} pontos`} antes de publicar</h2>
          <ul className="lista">
            {problemas.slice(0, 20).map(p => (
              <li key={p.texto} className="linha-acao"><div>{p.texto}</div>{p.itemId && conteudo.itens.some(i => i.id === p.itemId) && <Botao icone={IconPencil} onClick={() => ir('checklist', 'pergunta', p.itemId, ...(p.aba ? [p.aba] : []))}>Corrigir</Botao>}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="bloco">
        <div className="titulo-nota"><h2>O que vai mudar</h2>{mudancas.length > 0 && <Botao tipo="texto" onClick={() => ir('checklist', 'mudancas')}>Ver uma a uma</Botao>}</div>
        {mudancas.length === 0 ? <p>Nenhuma mudança por publicar.</p> : (
          <ul className="contas">
            {CONTAS.map(([t, um, varios]) => [mudancas.filter(m => m.tipo === t).length, um, varios]).filter(([n]) => n > 0).map(([n, um, varios]) => <li key={um}><strong>{n}</strong>{n === 1 ? um : varios}</li>)}
          </ul>
        )}
      </section>

      <div className="edicao">
        <section className="bloco">
          <h2>Aviso para quem usa o app</h2>
          <div className="campo">
            <label htmlFor="resumo">O que mudou</label>
            <p className="apoio">Já veio preenchido com as mudanças. Ajuste se quiser.</p>
            <textarea id="resumo" rows={6} maxLength={2000} value={resumo} onChange={e => setResumo(e.target.value)} />
          </div>
        </section>
        <aside aria-label="Como o aviso aparece">
          <h3>Como o aviso aparece</h3>
          <div className="celular do-aviso"><h3>O checklist foi atualizado</h3><p className="apoio">Versão {versao}</p><p>{resumo || 'Escreva o que mudou.'}</p></div>
        </aside>
      </div>

      <Marcar checked={conferi} onChange={e => setConferi(e.target.checked)}>Conferi os textos e as medidas com a norma</Marcar>
      <div role="alert" className={erro ? undefined : 'so-leitor'}>{erro && <Aviso tom="verm" icone={IconAlertTriangle}>{erro}</Aviso>}</div>
      {!celular && <div>{botao}</div>}
    </Pagina>
  );
}
