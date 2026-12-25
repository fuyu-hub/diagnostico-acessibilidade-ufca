import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { temChecklist } from '../dados/checklist';
import { useVistoria } from '../contexto/VistoriaContext';
import Topbar from './Topbar';

/**
 * Só abre a tela de uma vistoria quando o aparelho tem o checklist da versão dela.
 * Acontece com vistoria importada de outro aparelho: aqui ele é baixado.
 */
export default function ComChecklist({ children }) {
  const { id } = useParams();
  const { getVistoria, carregando } = useVistoria();
  const vistoria = getVistoria(id);
  if (carregando || !vistoria || temChecklist(vistoria)) return children;
  return <BaixarChecklist key={vistoria.versaoChecklist} versao={vistoria.versaoChecklist} />;
}

function BaixarChecklist({ versao }) {
  const { baixarChecklist } = useVistoria();
  const [erro, setErro] = useState('');

  const tentar = useCallback(() => {
    baixarChecklist(versao).catch(err => setErro(navigator.onLine
      ? err.message
      : 'Conecte-se à internet para baixar. É só uma vez; depois, funciona sem internet.'));
  }, [baixarChecklist, versao]);

  useEffect(() => {
    tentar();
    window.addEventListener('online', tentar);
    return () => window.removeEventListener('online', tentar);
  }, [tentar]);

  return (
    <div className="app-shell">
      <Topbar titulo="Checklist da vistoria" voltar="/" />
      <main className="tela-body" style={{ padding: '32px 20px 48px', display: 'grid', gap: 16, justifyItems: 'start', alignContent: 'start' }}>
        <h2 style={{ fontSize: '1.25rem', color: 'var(--text-strong)' }}>
          {erro ? 'Falta o checklist desta vistoria' : 'Baixando o checklist desta vistoria…'}
        </h2>
        <p style={{ color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          Ela foi feita com a versão {versao} do checklist, que este aparelho ainda não tem. As respostas estão guardadas.
        </p>
        <p role="alert" style={{ color: 'var(--text-danger)', lineHeight: 1.5 }}>{erro}</p>
        {erro && (
          <button type="button" className="btn-nav primario" onClick={() => { setErro(''); tentar(); }}>Tentar de novo</button>
        )}
      </main>
    </div>
  );
}
