import { useState } from 'react';
import { juntarHistorico, proximaVersao } from '../edicao';
import { dataBr } from '../formato';
import { mensagemDeFalha, publicarConteudo } from './Publicar';

/** Versões publicadas. Voltar a uma delas publica o mesmo conteúdo com um número novo. */
export default function Versoes({ carga, temRascunho, onPublicada }) {
  const [ocupado, setOcupado] = useState('');
  const [erro, setErro] = useState('');
  const atual = carga.atual ?? '1.0';
  const nova = proximaVersao(carga.versoes.map(v => v.versao));
  const lista = [...carga.versoes].sort((a, b) => Number(b.versao.split('.')[0]) - Number(a.versao.split('.')[0]) || Number(b.versao.split('.')[1]) - Number(a.versao.split('.')[1]));

  async function voltar(v) {
    const aviso = temRascunho ? ' O rascunho em andamento é mantido.' : '';
    if (!window.confirm(`Voltar ao conteúdo da versão ${v.versao}? Ele é publicado agora, como versão ${nova}, para as vistorias novas.${aviso}`)) return;
    setOcupado(v.versao);
    setErro('');
    try {
      const conteudo = juntarHistorico(v.conteudo, carga.versoes.map(x => x.conteudo));
      onPublicada(await publicarConteudo({ conteudo, resumo: `Voltou ao conteúdo da versão ${v.versao}.`, carga, apagarRascunho: false }));
    } catch (err) {
      setErro(mensagemDeFalha(err));
      setOcupado('');
    }
  }

  return (
    <section aria-labelledby="t-versoes">
      <h2 id="t-versoes">Versões</h2>
      <p role="alert" className="erro">{erro}</p>
      <ul className="perguntas">
        {lista.map(v => (
          <li key={v.versao}>
            <span>
              <strong>Versão {v.versao}</strong>{v.publicadaEm && `, de ${dataBr(v.publicadaEm)}`}{v.versao === atual && ' · valendo agora'}
              <span className="apoio resumo-versao">{v.resumo}</span>
            </span>
            {v.versao !== atual && <button type="button" disabled={Boolean(ocupado)} onClick={() => voltar(v)}>{ocupado === v.versao ? 'Publicando…' : 'Voltar a esta'}</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
