import { useCallback, useEffect, useState } from 'react';
import {
  IconAlertTriangle, IconChartBar, IconClipboardList, IconCloudDownload, IconDeviceDesktop, IconLetterCase, IconListCheck, IconLogout, IconMoon, IconSun,
} from '@tabler/icons-react';
import { registrarChecklist, temChecklist } from '../src/dados/checklist';
import { lerVersoes, listarColeta, listarProgresso, sair } from './nuvem';
import { TEXTOS, mudarAparencia, useAparencia } from './aparencia';
import { Alterna, Aviso, Botao, Carregando, Janela, Pagina } from './pecas';
import { ir, partesDe, useEndereco } from './rota';
import { ContextoAparencia, usePerguntar } from './uso';
import Analise from './Analise';
import Andamento from './Andamento';
import Coleta from './Coleta';
import Dados from './Dados';
import Importar from './Importar';
import Checklist from './editor/Checklist';
import { useRascunho } from './editor/useRascunho';
import Vistoria from './Vistoria';

const AREAS = [
  ['analise', 'Análise', IconChartBar], ['vistorias', 'Vistorias', IconClipboardList],
  ['checklist', 'Checklist', IconListCheck], ['backup', 'Backup', IconCloudDownload],
];

function Aparencia({ onFechar, onSair }) {
  const a = useAparencia();
  return (
    <Janela titulo="Aparência" estreita onFechar={onFechar}>
      <div className="campo">
        <h3>Tema</h3>
        <Alterna rotulo="Tema" opcoes={[['claro', 'Claro', IconSun], ['escuro', 'Escuro', IconMoon], ['auto', 'Do aparelho', IconDeviceDesktop]]} valor={a.tema} onMudar={tema => mudarAparencia({ tema })} />
      </div>
      <div className="campo">
        <h3>Tamanho do texto</h3>
        <Alterna rotulo="Tamanho do texto" opcoes={TEXTOS} valor={a.texto} onMudar={texto => mudarAparencia({ texto })} />
      </div>
      <Botao icone={IconLogout} cheio onClick={onSair}>Sair do painel</Botao>
    </Janela>
  );
}

/** Área de quem entrou: carrega a coleta uma vez e a divide entre as telas. */
export default function Equipe() {
  const [area, ...resto] = partesDe(useEndereco());
  const [registros, setRegistros] = useState(null);
  const [progresso, setProgresso] = useState(null); // null: não foi possível ler
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [aparencia, setAparencia] = useState(false);
  // Guardados aqui para continuarem iguais ao voltar de uma vistoria
  const [filtrosAnalise, setFiltrosAnalise] = useState(null);
  const [filtrosLista, setFiltrosLista] = useState(null);
  const rascunho = useRascunho(area === 'checklist');
  const perguntar = usePerguntar();
  const { emUso } = useAparencia();

  // As versões vêm antes: a nota de cada vistoria depende das perguntas da versão dela
  const carregar = useCallback(() => Promise.all([listarColeta(), lerVersoes(), listarProgresso().catch(() => null)]).then(
    ([lista, { versoes }, abertas]) => {
      versoes.forEach(v => registrarChecklist(v.conteudo, v.versao));
      setRegistros(lista);
      setProgresso(abertas);
      setErro('');
    },
    () => setErro('Não foi possível carregar as vistorias. Verifique a internet e tente de novo.'),
  ), []);

  useEffect(() => { carregar(); }, [carregar]);

  async function sairDoPainel() {
    setAparencia(false);
    if (rascunho.pendente && !(await rascunho.salvar())
      && !(await perguntar({ titulo: 'Sair sem salvar?', texto: 'As últimas mudanças do checklist não foram salvas e serão perdidas.', confirmar: 'Sair sem salvar', perigo: true }))) return;
    sair();
  }

  function irPara(destino) {
    setAviso('');
    ir(destino);
  }

  function aoExcluir(id) {
    setRegistros(lista => lista.filter(r => r.id !== id));
    setAviso('Vistoria excluída da coleta. Apague também a cópia no Google Drive.');
    ir('vistorias');
  }

  // A que acabou de ser concluída pode estar nas duas listas até o aparelho apagar o andamento
  const recebidas = new Set(registros?.map(r => r.id));
  const andamento = progresso?.filter(r => !recebidas.has(r.id)) ?? null;

  function aoExcluirAndamento(id) {
    setProgresso(lista => lista.filter(r => r.id !== id));
    setAviso('Vistoria excluída da lista.');
  }

  let tela;
  if (area === 'checklist') {
    tela = <Checklist rascunho={rascunho} partes={resto} />;
  } else if (area === 'backup') {
    tela = <Dados />;
  } else if (!registros) {
    const titulo = area === 'vistorias' ? 'Vistorias' : 'Análise geral';
    tela = erro
      ? <Pagina titulo={titulo}><Aviso tom="verm" icone={IconAlertTriangle} role="alert" acao={<Botao onClick={carregar}>Tentar de novo</Botao>}>{erro}</Aviso></Pagina>
      : <Carregando titulo={titulo} />;
  } else if (area === 'vistorias' && resto[0] === 'importar') {
    tela = <Importar registros={registros} onGravadas={carregar} />;
  } else if (area === 'vistorias' && resto[0] === 'andamento') {
    tela = <Andamento registros={andamento} concluidas={registros.length} aviso={aviso} onAtualizar={carregar} onExcluida={aoExcluirAndamento} />;
  } else if (area === 'vistorias' && resto[0]) {
    const registro = registros.find(r => r.id === resto[0]);
    tela = registro
      ? <Vistoria key={registro.id} registro={registro} aba={resto[1]} onExcluida={aoExcluir} />
      : <Pagina titulo="Vistoria não encontrada" volta={{ para: ['vistorias'], nome: 'Vistorias' }}><p>Ela pode ter sido excluída da coleta.</p></Pagina>;
  } else if (area === 'vistorias') {
    tela = <Coleta registros={registros} andamento={andamento} aviso={aviso} filtros={filtrosLista} onFiltros={setFiltrosLista} onAtualizar={carregar} onExcluida={aoExcluir} erro={erro} />;
  } else {
    tela = <Analise registros={registros.filter(temChecklist)} filtros={filtrosAnalise} onFiltros={setFiltrosAnalise} />;
  }

  const ativa = AREAS.some(([id]) => id === area) ? area : 'analise';
  return (
    <ContextoAparencia.Provider value={() => setAparencia(true)}>
      <div className="casca">
        <aside className="lateral" aria-label="Menu">
          <div className="marca"><img src="/favicon.svg" alt="" width="36" height="36" /><span><strong>Painel da equipe</strong><small>Caminho Acessível</small></span></div>
          <nav aria-label="Telas do painel">
            {AREAS.map(([id, nome, Icone]) => (
              <button key={id} type="button" aria-current={ativa === id ? 'page' : undefined} onClick={() => irPara(id)}><Icone size={22} aria-hidden="true" /><span>{nome}</span></button>
            ))}
          </nav>
          <div className="lateral-fim">
            <Alterna rotulo="Tema" opcoes={[['claro', 'Claro', IconSun], ['escuro', 'Escuro', IconMoon]]} valor={emUso} onMudar={tema => mudarAparencia({ tema })} />
            <Botao icone={IconLetterCase} onClick={() => setAparencia(true)}>Tamanho do texto</Botao>
            <Botao icone={IconLogout} onClick={sairDoPainel}>Sair</Botao>
          </div>
        </aside>
        {tela}
      </div>
      {aparencia && <Aparencia onFechar={() => setAparencia(false)} onSair={sairDoPainel} />}
    </ContextoAparencia.Provider>
  );
}
