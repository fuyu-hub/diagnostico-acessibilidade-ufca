import { useMemo, useState } from 'react';
import { registrarChecklist } from '../../src/dados/checklist';
import { CAMPOS, nomeDaSecao, problemasParaPublicar, proximaVersao, resumoSugerido, temImagemPropria, triagensDe } from '../edicao';
import { Conflito, publicarVersao } from '../nuvem';
import { descricaoPadrao } from './imagens';

/** Publica e devolve o número novo. Usada também para voltar a uma versão antiga. */
export async function publicarConteudo({ conteudo, resumo, carga, apagarRascunho }) {
  const versao = proximaVersao(carga.versoes.map(v => v.versao));
  await publicarVersao({ versao, formato: temImagemPropria(conteudo) ? 2 : 1, conteudo, resumo: resumo.trim(), esperada: carga.atual, apagarRascunho });
  registrarChecklist(conteudo, versao);
  return versao;
}

export const mensagemDeFalha = err => (err instanceof Conflito
  ? 'Outra pessoa publicou enquanto você revisava. Recarregue a página para comparar de novo.'
  : 'Não foi possível publicar. Nada mudou nos apps. Verifique a internet e tente de novo.');

function mostrar(campo, item, conteudo) {
  if (campo === 'dependeDe') return triagensDe(item).map(id => conteudo.itens.find(i => i.id === id)?.pergunta ?? id).join('; ') || '(nenhuma)';
  if (campo === 'secaoId') return nomeDaSecao(conteudo.secoes.find(s => s.id === item.secaoId));
  return item[campo] || '(vazio)';
}

export default function Publicar({ rascunho, diferencas: d, onPublicada }) {
  const { carga, conteudo, salvar } = rascunho;
  const problemas = useMemo(() => problemasParaPublicar(conteudo, descricaoPadrao), [conteudo]);
  const [resumo, setResumo] = useState(() => resumoSugerido(d, conteudo));
  const [conferi, setConferi] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const versao = proximaVersao(carga.versoes.map(v => v.versao));

  async function publicar() {
    setOcupado(true);
    setErro('');
    try {
      // O rascunho salvo primeiro: se outra aba o mudou, a publicação para aqui
      if (!(await salvar())) throw new Error();
      onPublicada(await publicarConteudo({ conteudo, resumo, carga, apagarRascunho: true }));
    } catch (err) {
      setErro(mensagemDeFalha(err));
      setOcupado(false);
    }
  }

  return (
    <section aria-labelledby="t-publicar">
      <h2 id="t-publicar">Revisar e publicar a versão {versao}</h2>
      {problemas.length > 0 && (
        <div className="atencao">
          <p><strong>Corrija antes de publicar:</strong></p>
          <ul>{problemas.slice(0, 20).map(p => <li key={p}>{p}</li>)}</ul>
        </div>
      )}

      {d.secoes.length > 0 && <><h3>Seções</h3><ul className="diferencas">{d.secoes.map(s => <li key={s}>{s}</li>)}</ul></>}
      {d.novas.length > 0 && <><h3>Perguntas novas ({d.novas.length})</h3><ul className="diferencas">{d.novas.map(i => <li key={i.id}>{i.pergunta || 'Sem texto'}</li>)}</ul></>}
      {d.arquivadas.length > 0 && <><h3>Perguntas retiradas ({d.arquivadas.length})</h3><ul className="diferencas">{d.arquivadas.map(i => <li key={i.id}>{i.pergunta}</li>)}</ul></>}
      {d.alteradas.length > 0 && (
        <>
          <h3>Perguntas alteradas ({d.alteradas.length})</h3>
          {d.alteradas.map(({ antes, depois, campos }) => (
            <details key={depois.id}>
              <summary><span>{depois.pergunta || 'Sem texto'}</span><small>{campos.map(c => CAMPOS[c]).join(', ')}</small></summary>
              {campos.map(c => (
                <dl key={c}>
                  <div><dt>{CAMPOS[c]}, antes</dt><dd>{mostrar(c, antes, carga.publicado)}</dd></div>
                  <div><dt>{CAMPOS[c]}, depois</dt><dd>{mostrar(c, depois, conteudo)}</dd></div>
                </dl>
              ))}
            </details>
          ))}
        </>
      )}
      {d.ordemMudou && <p>A ordem das perguntas ou seções mudou.</p>}

      <div className="campos">
        <label>
          O que mudou, para o aviso no app
          <textarea rows={5} maxLength={2000} value={resumo} onChange={e => setResumo(e.target.value)} />
        </label>
        <p className="apoio">Vistorias já criadas não mudam. As novas passam a usar a versão {versao}.</p>
        <label className="opcao"><input type="checkbox" checked={conferi} onChange={e => setConferi(e.target.checked)} /> Conferi os textos e as medidas com a norma</label>
        <p role="alert" className="erro">{erro}</p>
        <button type="button" className="principal" disabled={ocupado || !conferi || !resumo.trim() || problemas.length > 0} onClick={publicar}>
          {ocupado ? 'Publicando…' : `Publicar versão ${versao}`}
        </button>
      </div>
    </section>
  );
}
