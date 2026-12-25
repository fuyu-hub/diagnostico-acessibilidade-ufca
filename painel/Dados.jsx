import { useEffect, useState } from 'react';
import { baixarTudo, lerUltimoBackup } from './nuvem';
import { baixar, hoje } from './formato';

const DIAS_ALERTA = 8;

/** Cópias de segurança: a automática, semanal, e a que a equipe baixa para guardar em outro lugar. */
export default function Dados() {
  const [backup, setBackup] = useState(undefined); // undefined: lendo; null: nunca feito
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState(null);

  useEffect(() => {
    lerUltimoBackup().then(setBackup, () => setMensagem({ erro: true, texto: 'Não foi possível ler a data do último backup. Verifique a internet.' }));
  }, []);

  const dias = backup ? Math.floor((Date.now() - Date.parse(backup.feitoEm)) / 86400000) : null;

  async function baixarCopia() {
    setOcupado(true);
    setMensagem(null);
    try {
      const copia = await baixarTudo();
      baixar(`caminho-acessivel-${hoje()}.json`, JSON.stringify(copia), 'application/json');
      setMensagem({ texto: `Cópia baixada, com ${Object.keys(copia.documentos).length} documentos. Guarde-a em um lugar só da equipe.` });
    } catch {
      setMensagem({ erro: true, texto: 'Não foi possível baixar tudo. Verifique a internet e tente de novo.' });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main>
      <h1>Cópias de segurança</h1>
      <h2>Automática, toda semana</h2>
      {backup === undefined && !mensagem && <p role="status">Carregando…</p>}
      {backup && dias <= DIAS_ALERTA && <p>Última: <strong>{new Date(backup.feitoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</strong>, com {backup.vistorias} vistoria(s). Fica na pasta “Backups” do Google Drive.</p>}
      {backup && dias > DIAS_ALERTA && <p className="atencao" role="alert"><strong>A última foi há {dias} dias.</strong> Abra o script no Google e veja o que falhou em “Execuções”. Enquanto isso, baixe uma cópia abaixo.</p>}
      {backup === null && <p className="atencao"><strong>Ainda não foi feita nenhuma.</strong> Ela começa quando o script do Drive é instalado.</p>}

      <h2>Baixar tudo agora</h2>
      <p>Vistorias recebidas, versões do checklist, rascunho e imagens, em um arquivo. Baixe uma por mês e guarde fora do Google, para o caso de a conta ser perdida.</p>
      <p role={mensagem?.erro ? 'alert' : 'status'} className={mensagem?.erro ? 'erro' : 'apoio'}>{mensagem?.texto}</p>
      <div className="ferramentas">
        <button type="button" className="principal" disabled={ocupado} onClick={baixarCopia}>{ocupado ? 'Baixando…' : 'Baixar tudo'}</button>
      </div>
    </main>
  );
}
