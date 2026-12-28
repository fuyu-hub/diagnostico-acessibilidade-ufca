import { useState } from 'react';
import { IconAlertTriangle, IconCheck, IconRefresh, IconTrash } from '@tabler/icons-react';
import { dataBr, localDe, parteDe, quandoBr, texto } from './formato';
import { Abas, Aviso, Botao, BotaoIcone, Pagina, Selo } from './pecas';
import { trocar } from './rota';
import ExcluirVistoria from './ExcluirVistoria';

const DIAS_PARADA = 7;
const diasSemMudar = r => Math.max(0, Math.floor((Date.now() - Date.parse(texto(r.editadaEm))) / 86400000)) || 0;

/** Troca entre as recebidas e as que ainda estão sendo preenchidas. */
export const AbasVistorias = ({ valor, concluidas, andamento }) => (
  <Abas rotulo="Situação das vistorias" valor={valor} onMudar={v => trocar('vistorias', ...(v === 'andamento' ? [v] : []))}
    opcoes={[['concluidas', 'Concluídas', concluidas], ['andamento', 'Em andamento', andamento?.length]]} />
);

/** Vistorias começadas e não concluídas. Só o progresso: as respostas chegam na conclusão. */
export default function Andamento({ registros, concluidas, aviso, onAtualizar, onExcluida }) {
  const [aExcluir, setAExcluir] = useState(null);
  const [atualizando, setAtualizando] = useState(false);

  async function atualizar() {
    setAtualizando(true);
    await onAtualizar();
    setAtualizando(false);
  }

  return (
    <Pagina titulo="Vistorias" sub="Começadas e ainda não concluídas, da alterada mais recentemente para a mais antiga"
      acoes={<BotaoIcone nome={atualizando ? 'Atualizando' : 'Atualizar a lista'} icone={IconRefresh} disabled={atualizando} onClick={atualizar} />}
    >
      <AbasVistorias valor="andamento" concluidas={concluidas} andamento={registros} />
      {aviso && <Aviso tom="verde" icone={IconCheck} role="status">{aviso}</Aviso>}
      {!registros && <Aviso tom="verm" icone={IconAlertTriangle} role="alert" acao={<Botao disabled={atualizando} onClick={atualizar}>Tentar de novo</Botao>}>Não foi possível carregar as vistorias em andamento.</Aviso>}
      {registros?.length === 0 && (
        <section className="bloco"><h2>Nenhuma vistoria em andamento</h2><p>Elas aparecem aqui quando alguém começa uma vistoria no app, com internet.</p></section>
      )}
      {registros?.length > 0 && (
        <>
          <ul className="lista bloco junto">
            {registros.map(r => {
              const { feitos, total, pct } = parteDe(r);
              const dias = diasSemMudar(r);
              return (
                <li key={r.id} className="linha-cartao andamento">
                  <div>
                    <strong>{localDe(r)}</strong>
                    <small>{[r.ficha?.bairro, r.ficha?.cidade].map(texto).filter(Boolean).join(', ') || 'Cidade não informada'}</small>
                    <span className="andamento-barra"><span className="trilho" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span><span>{feitos} de {total} itens</span></span>
                    <small>Iniciada em {dataBr(r.iniciadaEm) || 'data não informada'} · Última alteração: {quandoBr(texto(r.editadaEm)) || 'não informada'}</small>
                    {dias >= DIAS_PARADA && <span><Selo tom="am" icone={IconAlertTriangle}>Parada há {dias} dias</Selo></span>}
                  </div>
                  <BotaoIcone nome={`Excluir da lista: ${localDe(r)}`} icone={IconTrash} onClick={() => setAExcluir(r)} />
                </li>
              );
            })}
          </ul>
          <p className="apoio">As respostas e a nota chegam quando a vistoria é concluída. Quem preenche sem internet aparece desatualizado até se conectar.</p>
        </>
      )}
      {aExcluir && <ExcluirVistoria andamento registro={aExcluir} onFechar={() => setAExcluir(null)} onExcluida={id => { setAExcluir(null); onExcluida(id); }} />}
    </Pagina>
  );
}
