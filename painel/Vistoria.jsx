import { useState } from 'react';
import { IconAlertTriangle, IconCheck, IconChevronDown, IconDownload, IconTrash, IconX } from '@tabler/icons-react';
import { checklistDaVistoria, temChecklist } from '../src/dados/checklist';
import { importada } from './calculos';
import { excluirDaColeta } from './nuvem';
import { baixar, dataBr, indiceDe, localDe, texto } from './formato';
import { Abas, Aviso, Botao, Janela, Nota, Pagina, Selo } from './pecas';
import { trocar } from './rota';
import { useCelular } from './uso';

const RESPOSTAS = { conforme: ['Conforme', 'verde', IconCheck], nao_conforme: ['Não conforme', 'verm', IconX], nao_aplica: ['Não se aplica', 'cin'] };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

const Dados = ({ lista }) => <dl className="dados">{lista.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}</dl>;

export default function Vistoria({ registro, aba: pedida, onExcluida }) {
  const [secaoId, setSecaoId] = useState(null);
  const [confirmando, setConfirmando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState('');
  const celular = useCelular();
  const aba = ['todas', 'dados'].includes(pedida) ? pedida : 'nao';

  const { ITENS_POR_SECAO, ITENS_TECNICOS, SECOES, numeroItem } = checklistDaVistoria(registro);
  const f = registro.ficha ?? {};
  const respostas = registro.respostas ?? {};
  const geral = indiceDe(ITENS_TECNICOS, respostas);
  const semResposta = ITENS_TECNICOS.filter(i => !RESPOSTAS[respostas[i.id]]).length;
  const dados = [
    ['Endereço', f.endereco], ['Bloco ou prédio', f.predio], ['Bairro', f.bairro], ['Cidade', f.cidade], ['Rede', f.rede],
    ['Nível de ensino', f.nivelEnsino], ['Alunos', f.numAlunos], ['Pavimentos', f.numPavimentos],
    ['Ano de construção', f.anoConstrucao], ['Data da vistoria', dataBr(f.data)],
    ['Horário', [f.horarioInicio, f.horarioTermino].map(texto).filter(Boolean).join(' a ')],
  ].map(([r, v]) => [r, texto(v)]);
  const faltam = dados.filter(([, v]) => !v).map(([r]) => r.toLowerCase());
  const registroDe = [
    [importada(registro) ? 'Importada em' : 'Recebida em', dataBr(registro.enviadaEm)],
    ['Checklist', `versão ${texto(registro.versaoChecklist) || 'não informada'}`],
    ...(importada(registro) ? [] : [['App', `versão ${texto(registro.versaoApp) || 'não informada'}`]]),
    ['Termo', texto(registro.versaoTermo) || 'não informado'], ['Código', registro.id],
  ];

  const secoes = SECOES.map(s => {
    const itens = ITENS_POR_SECAO[s.id].filter(i => i.tipo === 'tecnico');
    return { ...s, indice: indiceDe(itens, respostas), itens: aba === 'todas' ? itens : itens.filter(i => respostas[i.id] === 'nao_conforme') };
  });
  const primeira = secoes.find(s => s.itens.length) ?? secoes[0];
  const secao = secoes.find(s => s.id === secaoId) ?? primeira;

  const lista = s => (s.itens.length === 0
    ? <p className="apoio">Nenhum item não conforme nesta categoria.</p>
    : (
      <ul className="lista">
        {s.itens.map(i => {
          const [nome, tom, Icone] = RESPOSTAS[respostas[i.id]] ?? ['Sem resposta', 'cin'];
          return <li key={i.id} className="resposta"><span><span className="numero">{numeroItem(i)}.</span> {i.pergunta}</span><Selo tom={tom} icone={Icone}>{nome}</Selo></li>;
        })}
      </ul>
    ));

  async function excluir() {
    setExcluindo(true);
    setErro('');
    try {
      await excluirDaColeta(registro.id);
      onExcluida(registro.id);
    } catch {
      setErro('Não foi possível excluir. Verifique a internet e tente de novo.');
      setExcluindo(false);
    }
  }

  return (
    <Pagina titulo={localDe(registro)} volta={{ para: ['vistorias'], nome: 'Vistorias' }}
      sub={<><span>{[texto(f.cidade), dataBr(f.data)].filter(Boolean).join(' · ')}</span>{importada(registro) && <Selo>Importada</Selo>}</>}
      acoes={<Botao icone={IconDownload} onClick={() => baixar(`vistoria-${registro.id}.json`, JSON.stringify(registro, null, 2), 'application/json')}>Baixar JSON</Botao>}
    >
      {!temChecklist(registro) && <Aviso tom="am" icone={IconAlertTriangle}>Esta vistoria cita uma versão do checklist que não existe. O envio pode ser inválido.</Aviso>}
      <section className="bloco placar" aria-label="Resultado">
        <Nota nota={geral.nota} grande />
        <span className="selos">
          <Selo tom="verde">{plural(geral.conf, 'conforme', 'conformes')}</Selo>
          <Selo tom="verm">{plural(geral.nc, 'não conforme', 'não conformes')}</Selo>
          <Selo>{plural(geral.na, 'não se aplica', 'não se aplicam')}</Selo>
          {semResposta > 0 && <Selo tom="am">{semResposta} sem resposta</Selo>}
        </span>
      </section>

      <Abas rotulo="O que mostrar" valor={aba} onMudar={v => trocar('vistorias', registro.id, ...(v === 'nao' ? [] : [v]))}
        opcoes={[['nao', 'Não conformes', geral.nc], ['todas', celular ? 'Todas' : 'Todas as respostas', ITENS_TECNICOS.length], ['dados', 'Dados do local']]} />

      {aba !== 'dados' && celular && (
        <div className="lista bloco junto">
          {secoes.map(s => (
            <details key={`${aba}-${s.id}`} open={s.id === primeira.id} style={{ borderTop: s === secoes[0] ? 0 : '1px solid var(--linha)' }}>
              <summary><span>{s.nome}</span><Nota nota={s.indice.nota} nome={false} /><IconChevronDown size={18} aria-hidden="true" /></summary>
              {lista(s)}
            </details>
          ))}
        </div>
      )}
      {aba !== 'dados' && !celular && (
        <div className="dois-paineis">
          <div className="bloco categorias" role="group" aria-label="Categorias">
            {secoes.map(s => <button key={s.id} type="button" aria-pressed={s.id === secao.id} onClick={() => setSecaoId(s.id)}><span>{s.nome}</span><Nota nota={s.indice.nota} nome={false} /></button>)}
          </div>
          <section className="bloco" aria-live="polite">
            <div className="titulo-nota"><h2>{secao.nome}</h2><Nota nota={secao.indice.nota} /></div>
            {lista(secao)}
          </section>
        </div>
      )}

      {aba === 'dados' && (
        <>
          <section className="bloco"><h2>O local</h2><Dados lista={dados.filter(([, v]) => v)} />{faltam.length > 0 && <p className="apoio">Não informados: {faltam.join(', ')}.</p>}</section>
          <section className="bloco"><h2>Registro</h2><Dados lista={registroDe} /></section>
          <section className="campos">
            <div><h3>Excluir da coleta</h3><p>Use só para testes, envios repetidos ou pedidos de exclusão. Não é possível desfazer.</p></div>
            <div><Botao tipo="perigo" icone={IconTrash} onClick={() => { setErro(''); setConfirmando(true); }}>Excluir vistoria</Botao></div>
          </section>
        </>
      )}

      {confirmando && (
        <Janela titulo="Excluir esta vistoria?" travada={excluindo} onFechar={() => setConfirmando(false)} botoes={(
          <>
            <Botao disabled={excluindo} onClick={() => setConfirmando(false)}>Cancelar</Botao>
            <Botao tipo="perigo-cheio" disabled={excluindo} onClick={excluir}>{excluindo ? 'Excluindo…' : 'Excluir'}</Botao>
          </>
        )}>
          <p><strong>{localDe(registro)}</strong>{dataBr(f.data) && `, de ${dataBr(f.data)}`}. Não é possível desfazer.</p>
          <p>A cópia no Google Drive e a vistoria no aparelho de quem preencheu continuam existindo. Se ela for editada no aparelho, será enviada de novo.</p>
          <p role="alert" className="erro">{erro}</p>
        </Janela>
      )}
    </Pagina>
  );
}
