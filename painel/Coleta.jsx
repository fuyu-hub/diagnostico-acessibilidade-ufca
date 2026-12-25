import { useState } from 'react';
import { checklistDaVistoria, temChecklist } from '../src/dados/checklist';
import { coletaParaCsv } from '../src/dados/coletaCsv';
import { importada } from './calculos';
import { baixar, dataBr, filtrar, hoje, indiceDe, localDe, texto } from './formato';

export default function Coleta({ registros, aviso, onAbrir, onImportar }) {
  const [busca, setBusca] = useState('');
  const visiveis = filtrar(registros, busca);

  return (
    <main>
      <h1>Vistorias recebidas</h1>
      <p role="status" className="apoio">{aviso || `${visiveis.length} de ${registros.length} vistoria(s)`}</p>

      <div className="ferramentas">
        <label className="busca">
          Buscar por endereço, bloco, bairro, cidade ou rede
          <input type="search" value={busca} onChange={e => setBusca(e.target.value)} />
        </label>
        <button type="button" disabled={!visiveis.length}
          onClick={() => baixar(`coleta-${hoje()}.csv`, coletaParaCsv(visiveis), 'text/csv;charset=utf-8')}>Baixar CSV</button>
        <button type="button" disabled={!visiveis.length}
          onClick={() => baixar(`coleta-${hoje()}.json`, JSON.stringify(visiveis, null, 2), 'application/json')}>Baixar JSON</button>
        <button type="button" onClick={onImportar}>Importar antigas</button>
      </div>

      {!visiveis.length && (
        <p className="vazio">{registros.length ? 'Nenhuma vistoria corresponde à busca.' : 'Nenhuma vistoria recebida ainda. Elas aparecem aqui depois de concluídas no app.'}</p>
      )}
      {visiveis.length > 0 && (
        <div className="tabela" tabIndex={0} role="region" aria-label="Vistorias recebidas">
          <table>
            <thead><tr><th>Local</th><th>Cidade</th><th>Rede</th><th>Vistoria</th><th>Recebida</th><th>IAA</th></tr></thead>
            <tbody>
              {visiveis.map(r => {
                const { classificacao } = indiceDe(checklistDaVistoria(r).ITENS_TECNICOS, r.respostas);
                return (
                  <tr key={r.id}>
                    <td><button type="button" className="texto" onClick={() => onAbrir(r.id)}>{localDe(r)}</button></td>
                    <td>{texto(r.ficha?.cidade) || '–'}</td>
                    <td>{texto(r.ficha?.rede) || '–'}</td>
                    <td>{dataBr(r.ficha?.data) || '–'}</td>
                    <td>{dataBr(r.enviadaEm)}{importada(r) && <> <small>importada</small></>}</td>
                    <td><strong style={{ color: classificacao.corNota }}>{classificacao.notaFormatada}</strong> <small>{temChecklist(r) ? classificacao.rotulo.toLowerCase() : 'versão desconhecida'}</small></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
