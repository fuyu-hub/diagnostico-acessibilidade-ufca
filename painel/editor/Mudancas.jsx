import { useMemo, useState } from 'react';
import { IconArrowBackUp, IconChevronRight, IconHistory, IconListCheck, IconPencil } from '@tabler/icons-react';
import { CAMPOS } from '../edicao';
import { listarMudancas, quandoFoi, tituloDaMudanca } from '../historico';
import { diaBr, horaBr, quandoBr } from '../formato';
import { Alterna, Botao, Pagina } from '../pecas';
import { ir, trocar } from '../rota';
import { useCelular } from '../uso';
import { Detalhe, SeloMudanca } from './Diferenca';

const FILTROS = [['', 'Todas'], ['alterada', 'Alteradas'], ['criada', 'Criadas'], ['retirada', 'Retiradas'], ['secao', 'Seções e grupos'], ['ordem', 'Ordem']];

/** Edições do rascunho e versões publicadas, do mais novo ao mais antigo, separadas por dia. */
function PorData({ edicoes, versoes, chaves, abrir }) {
  const dias = new Map();
  [...edicoes.map(e => ({ ...e, edicao: true })), ...versoes.filter(v => v.publicadaEm).map(v => ({ quando: v.publicadaEm, versao: v.versao, titulo: v.resumo }))]
    .sort((a, b) => b.quando.localeCompare(a.quando))
    .forEach(e => { const d = diaBr(e.quando); dias.set(d, [...(dias.get(d) ?? []), e]); });
  return [...dias].map(([dia, lista]) => (
    <section key={dia} className="bloco">
      <h2>{dia}</h2>
      <ul className="lista">
        {lista.map((e, i) => (
          <li key={i} className="registro">
            <time dateTime={e.quando}>{horaBr(e.quando)}</time>
            {e.edicao ? <SeloMudanca {...e} /> : <span className="selo t-verde">Publicada</span>}
            <div>{e.edicao ? e.titulo : `Versão ${e.versao}`}{e.campos && <small>{e.campos.map(c => CAMPOS[c]).join(', ')}</small>}</div>
            {!e.edicao && <Botao tipo="texto" onClick={() => ir('checklist', 'versoes', e.versao)}>Ver a versão</Botao>}
            {e.edicao && (chaves.has(e.chave) ? <Botao tipo="texto" onClick={() => abrir(e.chave)}>Ver como era</Botao> : <small>Desfeita depois</small>)}
          </li>
        ))}
      </ul>
    </section>
  ));
}

/**
 * Lista de mudanças entre dois conteúdos, com a comparação de cada uma. Serve ao rascunho (com
 * `rascunho`: registro por data, abrir e desfazer) e às versões já publicadas (só leitura).
 * `caminho`: partes da rota desta tela; `alvo`: a chave da mudança aberta, ou "data".
 */
export default function Mudancas({ titulo, sub, volta, antes, depois, base, caminho, alvo, rascunho, acoes, rodape, topo, vazio }) {
  const [filtro, setFiltro] = useState('');
  const celular = useCelular();
  const lista = useMemo(() => listarMudancas(antes, depois), [antes, depois]);
  const quando = m => (rascunho ? quandoFoi(rascunho.edicoes, m.chave) : '');
  // As que têm data primeiro, da mais nova para a mais antiga; depois, na ordem do checklist
  const visiveis = useMemo(() => {
    const comData = lista.map((m, i) => ({ m, i, q: rascunho ? quandoFoi(rascunho.edicoes, m.chave) : '' }));
    return comData.sort((a, b) => b.q.localeCompare(a.q) || a.i - b.i).map(x => x.m).filter(m => !filtro || m.tipo === filtro);
  }, [lista, filtro, rascunho]);
  const porData = Boolean(rascunho) && alvo === 'data';
  const escolhida = lista.find(m => m.chave === alvo);
  const aberta = escolhida ?? (celular ? null : visiveis[0]);

  const detalhe = m => (
    <Detalhe key={m.chave} m={m} antes={antes} depois={depois} base={base} quando={quando(m)} acoes={rascunho && (
      <>
        {['alterada', 'criada'].includes(m.tipo) && <Botao icone={IconPencil} onClick={() => ir('checklist', 'pergunta', m.id)}>Abrir a pergunta</Botao>}
        {['secao', 'ordem'].includes(m.tipo) && depois.secoes.some(s => s.id === m.secaoId) && <Botao icone={IconPencil} onClick={() => ir('checklist', 'secao', m.secaoId)}>Abrir a seção</Botao>}
        <Botao icone={IconArrowBackUp} onClick={() => rascunho.desfazer(m)}>{m.tipo === 'retirada' ? 'Trazer de volta' : m.tipo === 'criada' ? 'Desfazer a criação' : 'Desfazer esta mudança'}</Botao>
      </>
    )} />
  );

  if (celular && escolhida) {
    return <Pagina titulo={{ alterada: 'Pergunta alterada', criada: 'Pergunta criada', retirada: 'Pergunta retirada', secao: 'Seção ou grupo', ordem: 'Ordem' }[escolhida.tipo]} volta={{ para: caminho, nome: titulo }}>{topo}<section className="bloco">{detalhe(escolhida)}</section></Pagina>;
  }

  const etiquetas = (
    <div className="etiquetas" role="group" aria-label="Mostrar">
      {FILTROS.map(([v, nome]) => [v, nome, v ? lista.filter(m => m.tipo === v).length : lista.length]).filter(([v, , n]) => !v || n > 0).map(([v, nome, n]) => (
        <button key={v} type="button" aria-pressed={filtro === v} onClick={() => { setFiltro(v); if (alvo) trocar(...caminho); }}>{nome}<span>{n}</span></button>
      ))}
    </div>
  );
  const semRegistro = rascunho && lista.some(m => !quando(m));

  return (
    <Pagina titulo={titulo} sub={sub} volta={volta} acoes={acoes} rodape={rodape}>
      {topo}
      {(lista.length > 0 || rascunho) && (
        <div className="mud-topo">
          {porData || !lista.length ? <p className="apoio">{porData && 'Cada edição do rascunho, e as versões já publicadas.'}</p> : etiquetas}
          {rascunho && <Alterna rotulo="Organizar" valor={porData ? 'data' : 'pergunta'} onMudar={v => trocar(...caminho, ...(v === 'data' ? ['data'] : []))} opcoes={[['pergunta', 'Por pergunta', IconListCheck], ['data', 'Por data', IconHistory]]} />}
        </div>
      )}
      {porData && semRegistro && <p className="apoio">As mudanças feitas antes de este registro existir aparecem só em “Por pergunta”.</p>}
      {porData && <PorData edicoes={rascunho.edicoes} versoes={rascunho.versoes} chaves={new Set(lista.map(m => m.chave))} abrir={chave => { setFiltro(''); ir(...caminho, chave); }} />}
      {!porData && lista.length === 0 && <section className="bloco"><p>{vazio}</p></section>}
      {!porData && visiveis.length > 0 && (
        <div className={celular ? undefined : 'dois-paineis mudancas'}>
          <div className={celular ? 'bloco junto' : 'bloco'}>
            <ul className="lista">
              {visiveis.map(m => (
                <li key={m.chave}>
                  <button type="button" className="mudanca" aria-current={!celular && m === aberta ? 'true' : undefined} onClick={() => (celular ? ir(...caminho, m.chave) : trocar(...caminho, m.chave))}>
                    <span>
                      <span className="m-topo"><SeloMudanca {...m} /><small>{quandoBr(quando(m)).replace(' às', '')}</small></span>
                      <span className="m-titulo">{tituloDaMudanca(m, depois)}</span>
                      {m.campos?.length > 0 && <small>{m.campos.map(c => CAMPOS[c]).join(', ')}</small>}
                    </span>
                    {celular && <IconChevronRight size={20} aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {!celular && aberta && <section className="bloco" aria-label="Comparação">{detalhe(aberta)}</section>}
        </div>
      )}
    </Pagina>
  );
}
