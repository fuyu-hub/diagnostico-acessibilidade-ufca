import { useEffect, useState } from 'react';
import { IconAlertTriangle, IconCheck, IconDownload } from '@tabler/icons-react';
import { baixarTudo, lerUltimoBackup } from './nuvem';
import { baixar, hoje } from './formato';
import { Aviso, Botao, Pagina, Selo } from './pecas';

const DIAS_ALERTA = 8;
const diasDesde = iso => Math.floor((Date.now() - Date.parse(iso)) / 86400000);

/** Cópias de segurança: a automática, semanal, e a que a equipe baixa para guardar em outro lugar. */
export default function Dados() {
  const [backup, setBackup] = useState(undefined); // undefined: lendo; null: nunca feito
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState(null);

  useEffect(() => {
    lerUltimoBackup().then(
      b => setBackup(b && { ...b, dias: diasDesde(b.feitoEm) }),
      () => setMensagem({ erro: true, texto: 'Não foi possível ler a data do último backup. Verifique a internet.' }),
    );
  }, []);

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
    <Pagina titulo="Backup" sub="Cópias de segurança das vistorias e do checklist">
      <div role={mensagem?.erro ? 'alert' : 'status'} className={mensagem ? undefined : 'so-leitor'}>
        {mensagem && <Aviso tom={mensagem.erro ? 'verm' : 'verde'} icone={mensagem.erro ? IconAlertTriangle : IconCheck}>{mensagem.texto}</Aviso>}
      </div>

      {backup === undefined && !mensagem && <div className="bloco" role="status" aria-label="Carregando"><span className="osso" style={{ width: '45%' }} /><span className="osso" /></div>}
      {backup === null && <Aviso tom="am" icone={IconAlertTriangle}><strong>Ainda não foi feito nenhum backup.</strong> Ele começa quando o script do Drive é instalado.</Aviso>}
      {backup?.dias > DIAS_ALERTA && (
        <Aviso tom="am" icone={IconAlertTriangle} role="alert">
          <strong>O último backup foi há {backup.dias} dias.</strong> Ele deveria ser semanal. No Google, abra o script e veja o que falhou em “Execuções”. Enquanto isso, baixe uma cópia.
        </Aviso>
      )}
      {backup?.dias <= DIAS_ALERTA && (
        <section className="bloco">
          <div className="selos"><h2>Backup automático</h2><Selo tom="verde" icone={IconCheck}>Em dia</Selo></div>
          <p>Último: <strong>{new Date(backup.feitoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</strong>, com {backup.vistorias} {backup.vistorias === 1 ? 'vistoria' : 'vistorias'}.</p>
          <p className="apoio">Feito toda semana, na pasta “Backups” do Google Drive.</p>
        </section>
      )}

      <section className="bloco">
        <h2>Baixar uma cópia agora</h2>
        <p>Um arquivo com vistorias, versões do checklist, rascunho e imagens. Baixe um por mês e guarde fora do Google, para o caso de a conta ser perdida.</p>
        <Botao tipo="principal" icone={IconDownload} disabled={ocupado} onClick={baixarCopia}>{ocupado ? 'Baixando…' : 'Baixar tudo'}</Botao>
      </section>
    </Pagina>
  );
}
