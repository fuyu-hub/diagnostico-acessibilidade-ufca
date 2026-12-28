import { useState } from 'react';
import { excluirDaColeta, excluirProgresso } from './nuvem';
import { dataBr, localDe } from './formato';
import { Botao, Janela } from './pecas';

/** Confirma e exclui uma vistoria da coleta ou, com `andamento`, da lista das não concluídas. */
export default function ExcluirVistoria({ registro, andamento, onFechar, onExcluida }) {
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState('');
  const data = dataBr(registro.ficha?.data);

  async function excluir() {
    setExcluindo(true);
    setErro('');
    try {
      await (andamento ? excluirProgresso : excluirDaColeta)(registro.id);
      onExcluida(registro.id);
    } catch {
      setErro('Não foi possível excluir. Verifique a internet e tente de novo.');
      setExcluindo(false);
    }
  }

  return (
    <Janela titulo={andamento ? 'Excluir da lista?' : 'Excluir esta vistoria?'} travada={excluindo} onFechar={onFechar} botoes={(
      <>
        <Botao disabled={excluindo} onClick={onFechar}>Cancelar</Botao>
        <Botao tipo="perigo-cheio" disabled={excluindo} onClick={excluir}>{excluindo ? 'Excluindo…' : 'Excluir'}</Botao>
      </>
    )}>
      <p><strong>{localDe(registro)}</strong>{data && `, de ${data}`}. Não é possível desfazer.</p>
      <p>{andamento
        ? 'A vistoria continua no aparelho de quem está preenchendo. Se ela for editada ou concluída lá, volta a aparecer no painel.'
        : 'A cópia no Google Drive e a vistoria no aparelho de quem preencheu continuam existindo. Se ela for editada no aparelho, será enviada de novo.'}</p>
      <p role="alert" className="erro">{erro}</p>
    </Janela>
  );
}
