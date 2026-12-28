import { useId, useMemo, useState } from 'react';
import { IconAlertTriangle, IconCheck, IconChevronRight, IconDownload, IconFilter, IconRefresh, IconSearch, IconTrash, IconUpload } from '@tabler/icons-react';
import { checklistDaVistoria, temChecklist } from '../src/dados/checklist';
import { classificarNota } from '../src/dados/classificacao';
import { coletaParaCsv } from '../src/dados/coletaCsv';
import { FAIXAS, importada, opcoesDe, recortar } from './calculos';
import { baixar, dataBr, filtrar, hoje, indiceDe, localDe, texto } from './formato';
import { Aviso, Botao, BotaoIcone, Janela, Menu, Nota, Pagina, Selo } from './pecas';
import { ir } from './rota';
import { useCelular } from './uso';
import { AbasVistorias } from './Andamento';
import ExcluirVistoria from './ExcluirVistoria';

const VAZIO = { busca: '', rede: null, faixa: '', origem: null };
const lugar = r => [r.ficha?.bairro, r.ficha?.cidade].map(texto).filter(Boolean).join(', ') || 'Cidade não informada';
const Marcas = ({ r }) => (importada(r) || !temChecklist(r)) && (
  <span className="selos">{importada(r) && <Selo>Importada</Selo>}{!temChecklist(r) && <Selo tom="am">Versão desconhecida</Selo>}</span>
);

export default function Coleta({ registros, andamento, aviso, erro, filtros, onFiltros, onAtualizar, onExcluida }) {
  const f = filtros ?? VAZIO;
  const [abertos, setAbertos] = useState(false);
  const [atualizando, setAtualizando] = useState(false);
  const [aExcluir, setAExcluir] = useState(null);
  const celular = useCelular();
  const id = useId();

  const comNota = useMemo(() => new Map(registros.map(r => [r.id, indiceDe(checklistDaVistoria(r).ITENS_TECNICOS, r.respostas).nota])), [registros]);
  const visiveis = useMemo(() => filtrar(recortar(registros, { rede: f.rede, origem: f.origem }), f.busca)
    .filter(r => !f.faixa || classificarNota(comNota.get(r.id)).rotulo === f.faixa), [registros, comNota, f]);
  const mudar = campos => onFiltros({ ...f, ...campos });
  const ligados = [f.rede !== null, f.faixa, f.origem].filter(Boolean).length;

  async function atualizar() {
    setAtualizando(true);
    await onAtualizar();
    setAtualizando(false);
  }

  const botaoExcluir = r => <BotaoIcone nome={`Excluir a vistoria: ${localDe(r)}${r.ficha?.data ? `, de ${dataBr(r.ficha.data)}` : ''}`} icone={IconTrash} onClick={() => setAExcluir(r)} />;
  const botaoAtualizar = <BotaoIcone nome={atualizando ? 'Atualizando' : 'Atualizar a lista'} icone={IconRefresh} disabled={atualizando} onClick={atualizar} />;
  const rede = (
    <div className="campo">
      <label htmlFor={`${id}r`}>Rede</label>
      <select id={`${id}r`} value={f.rede === null ? 'todas' : `v:${f.rede}`} onChange={e => mudar({ rede: e.target.value === 'todas' ? null : e.target.value.slice(2) })}>
        <option value="todas">Todas</option>
        {opcoesDe(registros, 'rede').map(o => <option key={o.chave} value={`v:${o.chave}`}>{o.rotulo}</option>)}
      </select>
    </div>
  );
  const faixa = (
    <div className="campo">
      <label htmlFor={`${id}f`}>Resultado</label>
      <select id={`${id}f`} value={f.faixa} onChange={e => mudar({ faixa: e.target.value })}>
        <option value="">Todos</option>
        {FAIXAS.map(x => <option key={x.rotulo} value={x.rotulo}>{x.rotulo.charAt(0) + x.rotulo.slice(1).toLowerCase()}</option>)}
      </select>
    </div>
  );

  return (
    <Pagina
      titulo="Vistorias"
      sub={<span role="status">{visiveis.length === registros.length ? `${registros.length} ${registros.length === 1 ? 'recebida' : 'recebidas'}, da mais nova para a mais antiga` : `${visiveis.length} de ${registros.length} vistorias`}</span>}
      acoes={(
        <>
          <Menu nome="Baixar" icone={IconDownload} disabled={!visiveis.length} itens={[
            { nome: 'Planilha (CSV)', fazer: () => baixar(`coleta-${hoje()}.csv`, coletaParaCsv(visiveis), 'text/csv;charset=utf-8') },
            { nome: 'Dados completos (JSON)', fazer: () => baixar(`coleta-${hoje()}.json`, JSON.stringify(visiveis, null, 2), 'application/json') },
          ]} />
          <Botao icone={IconUpload} onClick={() => ir('vistorias', 'importar')}>Importar antigas</Botao>
          {!celular && botaoAtualizar}
        </>
      )}
    >
      <AbasVistorias valor="concluidas" concluidas={registros.length} andamento={andamento} />
      {aviso && <Aviso tom="verde" icone={IconCheck} role="status">{aviso}</Aviso>}
      {erro && <Aviso tom="verm" icone={IconAlertTriangle} role="alert">{erro}</Aviso>}

      <div className={celular ? 'campos' : 'filtros-lista'}>
        <div className="campo">
          <label htmlFor={`${id}b`} className={celular ? 'so-leitor' : undefined}>Buscar</label>
          <div className="busca"><IconSearch size={20} aria-hidden="true" /><input id={`${id}b`} type="search" placeholder="Endereço, bairro ou cidade" value={f.busca} onChange={e => mudar({ busca: e.target.value })} /></div>
        </div>
        {celular ? <div className="linha-botoes"><Botao icone={IconFilter} onClick={() => setAbertos(true)}>{ligados ? `Filtros (${ligados})` : 'Filtros'}</Botao>{botaoAtualizar}</div> : <>{rede}{faixa}</>}
      </div>

      {!visiveis.length && (
        <section className="bloco">
          <h2>{registros.length ? 'Nenhuma vistoria encontrada' : 'Nenhuma vistoria recebida ainda'}</h2>
          <p>{registros.length ? 'Confira se o endereço está escrito como na vistoria, ou busque só pelo bairro ou pela cidade.' : 'Elas aparecem aqui depois de concluídas no app. Se você tem vistorias antigas, pode importá-las.'}</p>
          {registros.length > 0 && <Botao onClick={() => onFiltros(VAZIO)}>Limpar a busca e os filtros</Botao>}
        </section>
      )}

      {visiveis.length > 0 && celular && (
        <ul className="lista bloco junto">
          {visiveis.map(r => (
            <li key={r.id} className="linha-cartao">
              <button type="button" className="cartao" onClick={() => ir('vistorias', r.id)}>
                <span><strong>{localDe(r)}</strong><small>{lugar(r)} · {dataBr(r.ficha?.data) || dataBr(r.enviadaEm)}</small><Nota nota={comNota.get(r.id)} /><Marcas r={r} /></span>
                <IconChevronRight size={20} aria-hidden="true" />
              </button>
              {botaoExcluir(r)}
            </li>
          ))}
        </ul>
      )}
      {visiveis.length > 0 && !celular && (
        <div className="bloco rente">
          <table className="t">
            <thead><tr><th scope="col">Local</th><th scope="col">Rede</th><th scope="col">Vistoria</th><th scope="col">Recebida</th><th scope="col">IAA</th><th scope="col"><span className="so-leitor">Excluir</span></th></tr></thead>
            <tbody>
              {visiveis.map(r => (
                <tr key={r.id}>
                  <th scope="row"><button type="button" className="local" onClick={() => ir('vistorias', r.id)}><strong>{localDe(r)}</strong><small>{lugar(r)}</small></button></th>
                  <td>{texto(r.ficha?.rede) || '–'}</td>
                  <td>{dataBr(r.ficha?.data) || '–'}</td>
                  <td>{dataBr(r.enviadaEm)}</td>
                  <td><Nota nota={comNota.get(r.id)} /><Marcas r={r} /></td>
                  <td className="t-acao">{botaoExcluir(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {aExcluir && (
        <ExcluirVistoria registro={aExcluir} onFechar={() => setAExcluir(null)}
          onExcluida={id => { setAExcluir(null); onExcluida(id); }} />
      )}

      {abertos && (
        <Janela titulo="Filtros" onFechar={() => setAbertos(false)} botoes={(
          <>
            <Botao onClick={() => onFiltros({ ...VAZIO, busca: f.busca })}>Limpar</Botao>
            <Botao tipo="principal" onClick={() => setAbertos(false)}>Ver {visiveis.length} {visiveis.length === 1 ? 'vistoria' : 'vistorias'}</Botao>
          </>
        )}>
          {rede}{faixa}
        </Janela>
      )}
    </Pagina>
  );
}
