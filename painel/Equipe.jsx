import { useCallback, useEffect, useState } from 'react';
import { listarColeta, sair } from './nuvem';
import Analise from './Analise';
import Coleta from './Coleta';
import Vistoria from './Vistoria';

const ABAS = { analise: 'Análise', vistorias: 'Vistorias' };

/** Área de quem entrou: carrega a coleta uma vez e a divide entre as telas. */
export default function Equipe() {
  const [aba, setAba] = useState('analise');
  const [registros, setRegistros] = useState(null);
  const [erro, setErro] = useState('');
  const [abertaId, setAbertaId] = useState(null);
  const [aviso, setAviso] = useState('');

  const carregar = useCallback(() => listarColeta().then(
    lista => { setRegistros(lista); setErro(''); },
    () => setErro('Não foi possível carregar as vistorias. Verifique a internet e tente de novo.'),
  ), []);

  useEffect(() => { carregar(); }, [carregar]);

  const aberta = registros?.find(r => r.id === abertaId);

  function irPara(destino) {
    setAba(destino);
    setAbertaId(null);
    setAviso('');
  }

  function aoExcluir(id) {
    setRegistros(lista => lista.filter(r => r.id !== id));
    irPara('vistorias');
    setAviso('Vistoria excluída da coleta. Apague também a cópia no Google Drive.');
  }

  let tela;
  if (aberta) {
    tela = <Vistoria registro={aberta} voltarPara={ABAS[aba]} onVoltar={() => setAbertaId(null)} onExcluida={aoExcluir} />;
  } else if (!registros) {
    tela = <main>{!erro && <p role="status">Carregando…</p>}</main>;
  } else if (aba === 'analise') {
    tela = <Analise registros={registros} onAbrir={setAbertaId} />;
  } else {
    tela = <Coleta registros={registros} aviso={aviso} onAbrir={id => { setAviso(''); setAbertaId(id); }} />;
  }

  return (
    <>
      <header className="topo">
        <img src="/favicon.svg" alt="" width="32" height="32" />
        <strong>Painel da equipe</strong>
        <nav aria-label="Telas do painel">
          {Object.entries(ABAS).map(([id, nome]) => (
            <button key={id} type="button" className="texto" aria-current={aba === id ? 'page' : undefined} onClick={() => irPara(id)}>{nome}</button>
          ))}
        </nav>
        <button type="button" onClick={carregar}>Atualizar</button>
        <button type="button" onClick={sair}>Sair</button>
      </header>
      {erro && <p role="alert" className="erro faixa-erro">{erro}</p>}
      {tela}
    </>
  );
}
