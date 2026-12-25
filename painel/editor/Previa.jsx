import { useState } from 'react';
import { descricaoPadrao } from './imagens';

const ABAS = { comoAveriguar: 'Como verificar', dica: 'Dica', referencia: 'Norma' };

/** Aproximação da tela do celular, para conferir tamanho de texto e imagem enquanto se escreve. */
export default function Previa({ conteudo, item, src }) {
  const [aba, setAba] = useState('comoAveriguar');
  const triagem = item.tipo === 'triagem';
  const tecnicos = conteudo.itens.filter(i => i.tipo === 'tecnico');
  const opcoes = triagem ? ['Sim', 'Não'] : ['Conforme', 'Não conforme', 'Não se aplica'];

  return (
    <aside aria-label="Prévia no celular">
      <h3>Prévia no celular</h3>
      <div className="celular">
        <small>{conteudo.secoes.find(s => s.id === item.secaoId)?.nome}</small>
        <small>{triagem ? 'Triagem' : `Item ${tecnicos.indexOf(item) + 1} de ${tecnicos.length}`}</small>
        <p className="pergunta">{item.pergunta || 'Escreva a pergunta.'}</p>
        {src && <img src={src} alt={item.descricaoImagem || descricaoPadrao(item.imagem)} />}
        <div className="respostas" aria-hidden="true">{opcoes.map(o => <span key={o}>{o}</span>)}</div>
        {!triagem && (
          <>
            <div className="abas" role="group" aria-label="Apoio">
              {Object.entries(ABAS).map(([k, nome]) => <button key={k} type="button" className="texto" aria-pressed={aba === k} onClick={() => setAba(k)}>{nome}</button>)}
            </div>
            <p className="apoio">{item[aba] || 'Sem texto cadastrado.'}</p>
          </>
        )}
      </div>
    </aside>
  );
}
