import { useState } from 'react';
import { excluirDaColeta } from './nuvem';
import { dataBr, localDe } from './formato';
import { Botao, Janela } from './pecas';

/** Confirma e exclui uma vistoria da coleta. Aberta pela lista e pela própria vistoria. */
export default function ExcluirVistoria({ registro, onFechar, onExcluida }) {
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState('');
  const data = dataBr(registro.ficha?.data);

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
    <Janela titulo="Excluir esta vistoria?" travada={excluindo} onFechar={onFechar} botoes={(
      <>
        <Botao disabled={excluindo} onClick={onFechar}>Cancelar</Botao>
        <Botao tipo="perigo-cheio" disabled={excluindo} onClick={excluir}>{excluindo ? 'Excluindo…' : 'Excluir'}</Botao>
      </>
    )}>
      <p><strong>{localDe(registro)}</strong>{data && `, de ${data}`}. Não é possível desfazer.</p>
      <p>A cópia no Google Drive e a vistoria no aparelho de quem preencheu continuam existindo. Se ela for editada no aparelho, será enviada de novo.</p>
      <p role="alert" className="erro">{erro}</p>
    </Janela>
  );
}
