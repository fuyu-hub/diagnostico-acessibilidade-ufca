import { useEffect, useState } from 'react';
import { IconListCheck } from '@tabler/icons-react';
import { useVistoria } from '../contexto/VistoriaContext';
import { lerVersaoVista, novidadesDesde, publicacaoAtual, registrarVersaoVista } from '../dados/versoesChecklist';
import MudancasChecklist from './MudancasChecklist';

/**
 * Aviso na tela inicial de que o checklist mudou, até a pessoa tocar em "Entendi".
 * Quem abre o app pela primeira vez já começa na versão nova: não há o que avisar.
 */
export default function AvisoChecklist() {
  const { vistorias, carregando } = useVistoria();
  const [vista, setVista] = useState(lerVersaoVista);
  const versao = publicacaoAtual()?.versao;
  const primeiroUso = !carregando && Boolean(versao) && vista === null && vistorias.length === 0;

  function marcarVista() {
    registrarVersaoVista(versao);
    setVista(versao);
  }

  useEffect(() => {
    if (!primeiroUso) return;
    registrarVersaoVista(versao);
    setVista(versao);
  }, [primeiroUso, versao]);

  const novidades = carregando || primeiroUso ? [] : novidadesDesde(vista);

  return (
    <div role="status">
      {novidades.length > 0 && (
        <section
          className="cartao"
          aria-labelledby="aviso-checklist"
          style={{ display: 'grid', gap: 12, marginBottom: 20, borderColor: 'var(--accent)', lineHeight: 1.5 }}
        >
          <h2 id="aviso-checklist" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '1.125rem', color: 'var(--text-strong)' }}>
            <IconListCheck size={22} color="var(--accent)" aria-hidden="true" /> O checklist foi atualizado
          </h2>
          <MudancasChecklist mudancas={novidades} />
          <p style={{ color: 'var(--text-secondary)' }}>
            Vale para as vistorias que você criar a partir de agora. As já criadas continuam como estão.
          </p>
          <button type="button" className="btn-nav primario" onClick={marcarVista}>Entendi</button>
        </section>
      )}
    </div>
  );
}
