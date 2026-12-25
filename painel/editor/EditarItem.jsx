import { useEffect, useRef, useState } from 'react';
import { arquivarItem, gruposDaSecao, levarItem, mudarItem, nomeDaSecao, substituirItem, triagensDe } from '../edicao';
import { IMAGENS_DO_APP, descricaoPadrao, enviarArquivo, useImagem } from './imagens';
import Previa from './Previa';

const TEXTOS = [
  ['comoAveriguar', 'Como verificar', 'Diga o instrumento, onde medir e o valor esperado.', 4],
  ['dica', 'Dica', 'Erros comuns e quando marcar "Não se aplica".', 3],
  ['referencia', 'Referência da norma', 'Ex.: NBR 9050:2020 - 6.12.3', 2],
];

/** Todas as perguntas abaixo de uma triagem: escolhê-las como pai faria um círculo. */
function abaixoDe(itens, id, vistos = new Set()) {
  itens.filter(i => triagensDe(i).includes(id) && !vistos.has(i.id)).forEach(i => { vistos.add(i.id); abaixoDe(itens, i.id, vistos); });
  return vistos;
}

export default function EditarItem({ conteudo, item, publicado, onMudar, onAbrir, onFechar }) {
  const [enviando, setEnviando] = useState(false);
  const [erroImagem, setErroImagem] = useState('');
  const titulo = useRef(null);
  const arquivo = useRef(null);
  // O envio da imagem demora: ao terminar, vale o conteúdo de agora, não o de quando começou
  const agora = useRef(conteudo);
  useEffect(() => { agora.current = conteudo; });
  const src = useImagem(item.imagem);
  const triagem = item.tipo === 'triagem';

  useEffect(() => { titulo.current?.focus(); }, []);

  const mudar = campos => onMudar(mudarItem(conteudo, item.id, campos));
  const proibidas = triagem ? abaixoDe(conteudo.itens, item.id) : new Set();
  const pais = triagensDe(item);
  const candidatas = conteudo.itens.filter(i => i.tipo === 'triagem' && i.id !== item.id && !proibidas.has(i.id));
  const controladas = conteudo.itens.filter(i => triagensDe(i).includes(item.id));
  const mudouPergunta = publicado && publicado.pergunta !== item.pergunta;
  const grupos = gruposDaSecao(conteudo, item.secaoId);

  function arquivar() {
    const aviso = triagem && controladas.length > 0 ? ` As ${controladas.length} perguntas que ela controla passam a aparecer sempre.` : '';
    if (!window.confirm(`Arquivar esta pergunta? Ela sai das vistorias novas e pode ser restaurada.${aviso}`)) return;
    onMudar(arquivarItem(conteudo, item.id));
    onFechar();
  }

  function separar() {
    const { conteudo: novo, id } = substituirItem(conteudo, item.id, publicado);
    onMudar(novo);
    onAbrir(id);
  }

  async function aoEscolherArquivo(e) {
    const escolhido = e.target.files?.[0];
    e.target.value = '';
    if (!escolhido) return;
    setEnviando(true);
    setErroImagem('');
    try {
      const imagem = await enviarArquivo(escolhido);
      onMudar(mudarItem(agora.current, item.id, { imagem, descricaoImagem: '' }));
    } catch (err) {
      setErroImagem(err.message?.startsWith('Missing') ? 'O servidor recusou a imagem.' : err.message || 'Não foi possível enviar a imagem.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="edicao">
      <form className="campos" onSubmit={e => e.preventDefault()}>
        <h2 ref={titulo} tabIndex={-1}>{triagem ? 'Triagem' : 'Pergunta'} <small>código {item.id}</small></h2>

        <label>
          Texto da pergunta
          <textarea rows={4} value={item.pergunta} onChange={e => mudar({ pergunta: e.target.value })} />
        </label>
        {mudouPergunta && (
          <div className="atencao">
            <p><strong>O sentido continua o mesmo?</strong> Se só ficou mais claro, siga em frente. Se agora pergunta outra coisa, crie uma pergunta nova: assim a análise não mistura respostas diferentes.</p>
            <button type="button" onClick={separar}>Mudou o sentido: criar pergunta nova</button>
          </div>
        )}

        {!triagem && TEXTOS.map(([campo, rotulo, ajuda, linhas]) => (
          <label key={campo}>
            {rotulo}
            <textarea rows={linhas} value={item[campo] ?? ''} placeholder={ajuda} onChange={e => mudar({ [campo]: e.target.value || null })} />
          </label>
        ))}

        <fieldset>
          <legend>Lugar no checklist</legend>
          <label>
            Seção
            <select value={item.secaoId} onChange={e => { const s = Number(e.target.value); onMudar(levarItem(conteudo, item.id, s, gruposDaSecao(conteudo, s)[0] ?? item.subgrupo)); }}>
              {conteudo.secoes.map(s => <option key={s.id} value={s.id}>{nomeDaSecao(s)}</option>)}
            </select>
          </label>
          <label>
            Grupo
            <select value={item.subgrupo} onChange={e => onMudar(levarItem(conteudo, item.id, item.secaoId, e.target.value))}>
              {grupos.map(g => <option key={g}>{g}</option>)}
            </select>
          </label>
        </fieldset>

        <fieldset>
          <legend>{triagem ? 'Só aparece se outra triagem for “Sim”' : 'Triagem'}</legend>
          <p className="apoio">Se a triagem escolhida for “Não”, esta pergunta vira “Não se aplica”. Com mais de uma, só quando todas forem “Não”.</p>
          {pais.map(id => (
            <div key={id} className="escolhida">
              <span>{conteudo.itens.find(i => i.id === id)?.pergunta}</span>
              <button type="button" aria-label="Retirar esta triagem" onClick={() => mudar({ dependeDe: pais.filter(p => p !== id) })}>Retirar</button>
            </div>
          ))}
          <label>
            Acrescentar triagem
            <select value="" onChange={e => mudar({ dependeDe: [...pais, Number(e.target.value)] })}>
              <option value="" disabled>{candidatas.length > pais.length ? 'Escolha…' : 'Nenhuma disponível'}</option>
              {conteudo.secoes.map(s => {
                const opcoes = candidatas.filter(c => c.secaoId === s.id && !pais.includes(c.id));
                return opcoes.length > 0 && <optgroup key={s.id} label={s.nome}>{opcoes.map(o => <option key={o.id} value={o.id}>{o.pergunta || 'Sem texto'}</option>)}</optgroup>;
              })}
            </select>
          </label>
        </fieldset>

        {triagem ? (
          <section aria-labelledby="t-controladas">
            <h3 id="t-controladas">Perguntas que esta triagem controla ({controladas.length})</h3>
            {controladas.length === 0 && <p className="apoio">Nenhuma ainda. Abra a pergunta que ela deve controlar e escolha esta triagem.</p>}
            <ul className="perguntas">{controladas.map(i => <li key={i.id}><button type="button" className="texto" onClick={() => onAbrir(i.id)}>{i.pergunta || 'Sem texto'}</button></li>)}</ul>
          </section>
        ) : (
          <fieldset>
            <legend>Imagem</legend>
            {item.imagem && (src ? <img className="miniatura" src={src} alt="" /> : <p className="apoio">Carregando a imagem…</p>)}
            <div className="ferramentas">
              <button type="button" disabled={enviando} onClick={() => arquivo.current.click()}>{enviando ? 'Enviando…' : item.imagem ? 'Trocar por um arquivo' : 'Enviar arquivo'}</button>
              {item.imagem && <button type="button" onClick={() => mudar({ imagem: null, descricaoImagem: undefined })}>Retirar imagem</button>}
              <input ref={arquivo} type="file" accept=".svg,.png,.jpg,.jpeg,.webp" hidden onChange={aoEscolherArquivo} />
            </div>
            <p role="alert" className="erro">{erroImagem}</p>
            <label>
              Usar uma que já está no app
              <select value={IMAGENS_DO_APP.includes(item.imagem) ? item.imagem : ''} onChange={e => mudar({ imagem: e.target.value, descricaoImagem: undefined })}>
                <option value="" disabled>Escolha…</option>
                {IMAGENS_DO_APP.map(n => <option key={n} value={n}>{n.replace('.svg', '').replaceAll('_', ' ')}</option>)}
              </select>
            </label>
            {item.imagem && (
              <label>
                Descrição da imagem, para quem não a vê
                <textarea rows={4} value={item.descricaoImagem ?? descricaoPadrao(item.imagem)} onChange={e => mudar({ descricaoImagem: e.target.value })} />
              </label>
            )}
            <p className="apoio">Confira cada medida do desenho com a norma antes de publicar.</p>
          </fieldset>
        )}

        <div className="ferramentas">
          <button type="button" className="principal" onClick={onFechar}>Concluir</button>
          <button type="button" className="perigo" onClick={arquivar}>Arquivar</button>
        </div>
      </form>

      <Previa conteudo={conteudo} item={item} src={src} />
    </div>
  );
}
