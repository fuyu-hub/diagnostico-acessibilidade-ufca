import { useCallback, useEffect, useRef, useState } from 'react';
import { registrarChecklist, temChecklist } from '../src/dados/checklist';
import { lerVersoes, listarColeta, sair } from './nuvem';
import Analise from './Analise';
import Coleta from './Coleta';
import Dados from './Dados';
import Importar from './Importar';
import Checklist from './editor/Checklist';
import Vistoria from './Vistoria';

const ABAS = { analise: 'Análise', vistorias: 'Vistorias', checklist: 'Checklist', dados: 'Backup' };

/** Área de quem entrou: carrega a coleta uma vez e a divide entre as telas. */
export default function Equipe() {
  const [aba, setAba] = useState('analise');
  const [registros, setRegistros] = useState(null);
  const [erro, setErro] = useState('');
  const [abertaId, setAbertaId] = useState(null);
  const [aviso, setAviso] = useState('');
  const [importando, setImportando] = useState(false);

  // Mudanças ainda não salvas no editor: sair da tela as perderia
  const sairDoEditor = useRef(() => true);

  // As versões vêm antes: a nota de cada vistoria depende das perguntas da versão dela
  const carregar = useCallback(() => Promise.all([listarColeta(), lerVersoes()]).then(
    ([lista, { versoes }]) => {
      versoes.forEach(v => registrarChecklist(v.conteudo, v.versao));
      setRegistros(lista);
      setErro('');
    },
    () => setErro('Não foi possível carregar as vistorias. Verifique a internet e tente de novo.'),
  ), []);

  useEffect(() => { carregar(); }, [carregar]);

  const aberta = registros?.find(r => r.id === abertaId);

  function irPara(destino) {
    if (aba === 'checklist' && destino !== aba && !sairDoEditor.current()) return;
    setAba(destino);
    setAbertaId(null);
    setAviso('');
    setImportando(false);
  }

  function aoExcluir(id) {
    setRegistros(lista => lista.filter(r => r.id !== id));
    irPara('vistorias');
    setAviso('Vistoria excluída da coleta. Apague também a cópia no Google Drive.');
  }

  let tela;
  if (aba === 'checklist') {
    tela = <Checklist podeSair={sairDoEditor} />;
  } else if (aba === 'dados') {
    tela = <Dados />;
  } else if (aberta) {
    tela = <Vistoria registro={aberta} voltarPara={ABAS[aba]} onVoltar={() => setAbertaId(null)} onExcluida={aoExcluir} />;
  } else if (!registros) {
    tela = <main>{!erro && <p role="status">Carregando…</p>}</main>;
  } else if (aba === 'analise') {
    tela = <Analise registros={registros.filter(temChecklist)} onAbrir={setAbertaId} />;
  } else if (importando) {
    tela = <Importar registros={registros} onGravadas={carregar} onVoltar={() => setImportando(false)} />;
  } else {
    tela = <Coleta registros={registros} aviso={aviso} onImportar={() => { setAviso(''); setImportando(true); }} onAbrir={id => { setAviso(''); setAbertaId(id); }} />;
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
        {['analise', 'vistorias'].includes(aba) && <button type="button" onClick={carregar}>Atualizar</button>}
        <button type="button" onClick={() => { if (sairDoEditor.current()) sair(); }}>Sair</button>
      </header>
      {erro && <p role="alert" className="erro faixa-erro">{erro}</p>}
      {tela}
    </>
  );
}
