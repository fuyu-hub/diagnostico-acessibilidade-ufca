import { useState } from 'react';
import { Abas } from '../pecas';
import { descricaoPadrao } from './imagens';

/** Aproximação da tela do celular, para conferir tamanho de texto e imagem enquanto se escreve. */
export default function Previa({ conteudo, item, src }) {
  const [aba, setAba] = useState('comoAveriguar');
  const triagem = item.tipo === 'triagem';
  const tecnicos = conteudo.itens.filter(i => i.tipo === 'tecnico');
  const opcoes = triagem ? ['Sim', 'Não'] : ['Conforme', 'Não conforme', 'Não se aplica'];

  return (
    <div className="celular">
      <p className="apoio">{conteudo.secoes.find(s => s.id === item.secaoId)?.nome} · {triagem ? 'Triagem' : `Item ${tecnicos.indexOf(item) + 1} de ${tecnicos.length}`}</p>
      <p className="c-pergunta">{item.pergunta || 'Escreva a pergunta.'}</p>
      {src && <img src={src} alt={item.descricaoImagem || descricaoPadrao(item.imagem)} />}
      {opcoes.map(o => <span key={o} className="c-opcao" aria-hidden="true">{o}</span>)}
      {!triagem && (
        <>
          <Abas rotulo="Apoio" valor={aba} onMudar={setAba} opcoes={[['comoAveriguar', 'Como verificar'], ['dica', 'Dica'], ['referencia', 'Norma']]} />
          <p className="apoio">{item[aba] || 'Sem texto cadastrado.'}</p>
        </>
      )}
    </div>
  );
}
