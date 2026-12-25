import { useEffect, useRef, useState } from 'react';
import { checklistDaVistoria, temChecklist } from '../src/dados/checklist';
import { importada } from './calculos';
import { excluirDaColeta } from './nuvem';
import { baixar, dataBr, indiceDe, localDe, texto } from './formato';

const ROTULO = { conforme: 'Sim', nao_conforme: 'Não', nao_aplica: 'N/A' };

export default function Vistoria({ registro, voltarPara, onVoltar, onExcluida }) {
  const [soNao, setSoNao] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState('');
  const dialogo = useRef(null);
  const titulo = useRef(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    titulo.current?.focus();
  }, []);

  const { ITENS_POR_SECAO, ITENS_TECNICOS, SECOES, numeroItem } = checklistDaVistoria(registro);
  const f = registro.ficha ?? {};
  const respostas = registro.respostas ?? {};
  const geral = indiceDe(ITENS_TECNICOS, respostas).classificacao;
  const dados = [
    ['Endereço', f.endereco], ['Bloco ou prédio', f.predio], ['Bairro', f.bairro], ['Cidade', f.cidade], ['Rede', f.rede],
    ['Nível de ensino', f.nivelEnsino], ['Alunos', f.numAlunos], ['Pavimentos', f.numPavimentos],
    ['Ano de construção', f.anoConstrucao], ['Data da vistoria', dataBr(f.data)],
    ['Horário', [f.horarioInicio, f.horarioTermino].map(texto).filter(Boolean).join(' a ')],
    [importada(registro) ? 'Importada em' : 'Recebida em', dataBr(registro.enviadaEm)],
    ['Versões', importada(registro)
      ? `checklist ${texto(registro.versaoChecklist)}, termo ${texto(registro.versaoTermo)}`
      : `checklist ${texto(registro.versaoChecklist)}, app ${texto(registro.versaoApp)}, termo ${texto(registro.versaoTermo)}`],
    ['Código', registro.id],
  ];
  const secoes = SECOES.map(s => {
    const itens = ITENS_POR_SECAO[s.id].filter(i => i.tipo === 'tecnico');
    return { ...s, itens, indice: indiceDe(itens, respostas) };
  });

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
    <main>
      <button type="button" className="texto" onClick={onVoltar}>← Voltar para {voltarPara}</button>
      <h1 ref={titulo} tabIndex={-1}>{localDe(registro)}</h1>
      <p className="nota"><strong style={{ color: geral.corNota }}>{geral.notaFormatada}</strong> IAA geral, {geral.rotulo.toLowerCase()}</p>

      <div className="ferramentas">
        <button type="button" onClick={() => baixar(`vistoria-${registro.id}.json`, JSON.stringify(registro, null, 2), 'application/json')}>Baixar JSON</button>
        <button type="button" className="perigo" onClick={() => dialogo.current.showModal()}>Excluir da coleta</button>
      </div>

      <h2>Dados</h2>
      <dl>{dados.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{texto(valor) || 'Não informado'}</dd></div>)}</dl>

      <h2>Resultado e respostas</h2>
      {!temChecklist(registro) && <p className="atencao">Esta vistoria cita uma versão do checklist que não existe. O envio pode ser inválido.</p>}
      <label className="opcao"><input type="checkbox" checked={soNao} onChange={e => setSoNao(e.target.checked)} /> Mostrar só as respostas “Não”</label>
      {secoes.map(({ id, nome, itens, indice }) => {
        const mostrados = itens.filter(i => !soNao || respostas[i.id] === 'nao_conforme');
        return (
          <details key={id}>
            <summary>
              <span>{nome}</span>
              <span><strong style={{ color: indice.classificacao.corNota }}>{indice.classificacao.notaFormatada}</strong> <small>{indice.nc} “Não”</small></span>
            </summary>
            {mostrados.length === 0 && <p className="apoio">Nenhuma resposta “Não”.</p>}
            <ul>
              {mostrados.map(i => (
                <li key={i.id}>
                  <span>{numeroItem(i)}. {i.pergunta}</span>
                  <strong className={`r-${ROTULO[respostas[i.id]] ? respostas[i.id] : 'sem'}`}>{ROTULO[respostas[i.id]] ?? 'Sem resposta'}</strong>
                </li>
              ))}
            </ul>
          </details>
        );
      })}

      <dialog ref={dialogo} aria-labelledby="titulo-excluir">
        <h2 id="titulo-excluir">Excluir esta vistoria da coleta?</h2>
        <p>{localDe(registro)}. Não é possível desfazer.</p>
        <p>A cópia no Google Drive e a vistoria no aparelho de quem preencheu continuam existindo. Se ela for editada no aparelho, será enviada de novo.</p>
        <p role="alert" className="erro">{erro}</p>
        <div className="ferramentas">
          <button type="button" autoFocus disabled={excluindo} onClick={() => dialogo.current.close()}>Cancelar</button>
          <button type="button" className="perigo" disabled={excluindo} onClick={excluir}>{excluindo ? 'Excluindo…' : 'Excluir'}</button>
        </div>
      </dialog>
    </main>
  );
}
