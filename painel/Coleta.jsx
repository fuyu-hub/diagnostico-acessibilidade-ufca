import { useCallback, useEffect, useState } from 'react';
import { ITENS_TECNICOS } from '../src/dados/checklist';
import { coletaParaCsv } from '../src/dados/coletaCsv';
import { listarColeta, sair } from './nuvem';
import { baixar, dataBr, filtrar, indiceDe, localDe, texto } from './formato';
import Vistoria from './Vistoria';

const hoje = () => new Date().toLocaleDateString('sv-SE');

export default function Coleta() {
  const [registros, setRegistros] = useState(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [abertaId, setAbertaId] = useState(null);
  const [aviso, setAviso] = useState('');

  const carregar = useCallback(() => listarColeta().then(
    lista => { setRegistros(lista); setErro(''); },
    () => setErro('Não foi possível carregar as vistorias. Verifique a internet e tente de novo.'),
  ), []);

  useEffect(() => { carregar(); }, [carregar]);

  const visiveis = filtrar(registros ?? [], busca);
  const aberta = registros?.find(r => r.id === abertaId);

  function aoExcluir(id) {
    setRegistros(lista => lista.filter(r => r.id !== id));
    setAbertaId(null);
    setAviso('Vistoria excluída da coleta. Apague também a cópia no Google Drive.');
  }

  return (
    <>
      <header className="topo">
        <img src="/favicon.svg" alt="" width="32" height="32" />
        <strong>Painel da equipe</strong>
        <button type="button" onClick={sair}>Sair</button>
      </header>

      {aberta ? <Vistoria registro={aberta} onVoltar={() => setAbertaId(null)} onExcluida={aoExcluir} /> : (
        <main>
          <h1>Vistorias recebidas</h1>
          <p role="status" className="apoio">
            {aviso || (registros ? `${visiveis.length} de ${registros.length} vistoria(s)` : !erro && 'Carregando…')}
          </p>
          {erro && <p role="alert" className="erro">{erro}</p>}

          <div className="ferramentas">
            <label className="busca">
              Buscar por endereço, bairro, cidade ou rede
              <input type="search" value={busca} onChange={e => { setBusca(e.target.value); setAviso(''); }} />
            </label>
            <button type="button" onClick={() => { setAviso(''); carregar(); }}>Atualizar</button>
            <button type="button" disabled={!visiveis.length}
              onClick={() => baixar(`coleta-${hoje()}.csv`, coletaParaCsv(visiveis), 'text/csv;charset=utf-8')}>Baixar CSV</button>
            <button type="button" disabled={!visiveis.length}
              onClick={() => baixar(`coleta-${hoje()}.json`, JSON.stringify(visiveis, null, 2), 'application/json')}>Baixar JSON</button>
          </div>

          {registros && !visiveis.length && (
            <p className="vazio">{registros.length ? 'Nenhuma vistoria corresponde à busca.' : 'Nenhuma vistoria recebida ainda. Elas aparecem aqui depois de concluídas no app.'}</p>
          )}
          {visiveis.length > 0 && (
            <div className="tabela" tabIndex={0} role="region" aria-label="Vistorias recebidas">
              <table>
                <thead><tr><th>Local</th><th>Cidade</th><th>Rede</th><th>Vistoria</th><th>Recebida</th><th>IAA</th></tr></thead>
                <tbody>
                  {visiveis.map(r => {
                    const { classificacao } = indiceDe(ITENS_TECNICOS, r.respostas);
                    return (
                      <tr key={r.id}>
                        <td><button type="button" className="texto" onClick={() => { setAviso(''); setAbertaId(r.id); }}>{localDe(r)}</button></td>
                        <td>{texto(r.ficha?.cidade) || '–'}</td>
                        <td>{texto(r.ficha?.rede) || '–'}</td>
                        <td>{dataBr(r.ficha?.data) || '–'}</td>
                        <td>{dataBr(r.enviadaEm)}</td>
                        <td><strong style={{ color: classificacao.corNota }}>{classificacao.notaFormatada}</strong> <small>{classificacao.rotulo.toLowerCase()}</small></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </main>
      )}
    </>
  );
}
