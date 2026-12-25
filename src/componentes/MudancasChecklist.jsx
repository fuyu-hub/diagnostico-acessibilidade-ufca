/** Lista do que mudou no checklist, da versão mais nova à mais antiga. */
export default function MudancasChecklist({ mudancas }) {
  return (
    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 12 }}>
      {mudancas.map(({ versao, resumo, publicadaEm }) => {
        const data = new Date(publicadaEm);
        return (
          <li key={versao}>
            <strong>Versão {versao}</strong>
            {!Number.isNaN(data.getTime()) && `, de ${data.toLocaleDateString('pt-BR')}`}
            <span style={{ display: 'block', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{resumo}</span>
          </li>
        );
      })}
    </ul>
  );
}
