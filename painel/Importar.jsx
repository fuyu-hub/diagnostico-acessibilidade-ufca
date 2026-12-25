import { useEffect, useMemo, useRef, useState } from 'react';
import { classificarNota } from '../src/dados/classificacao';
import { dataBr, texto } from './formato';
import { conferir, lerArquivo } from './importacao';
import { importarParaColeta } from './nuvem';

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Vistorias antigas, em JSON do app: ler, conferir e só então gravar na coleta. */
export default function Importar({ registros, onGravadas, onVoltar }) {
  const [lidas, setLidas] = useState([]);
  const [ajustes, setAjustes] = useState({}); // por vistoria: { escolhida, predio }
  const [erros, setErros] = useState([]);
  const [ocupado, setOcupado] = useState('');
  const [mensagem, setMensagem] = useState('');
  const titulo = useRef(null);

  useEffect(() => titulo.current?.focus(), []);

  const linhas = useMemo(
    () => conferir(lidas, registros).map(l => ({ ...l, ...(l.impede ? {} : ajustes[l.id]) })),
    [lidas, registros, ajustes],
  );
  const escolhidas = linhas.filter(l => l.escolhida);
  const ajustar = (id, mudanca) => setAjustes(a => ({ ...a, [id]: { ...a[id], ...mudanca } }));

  async function ler(evento) {
    const arquivos = [...evento.target.files];
    evento.target.value = '';
    if (!arquivos.length) return;
    setMensagem('');
    setOcupado('Lendo…');
    const novas = [];
    const falhas = [];
    for (const arquivo of arquivos) {
      try {
        const r = await lerArquivo(arquivo.name, await arquivo.text());
        novas.push(...r.lidas);
        falhas.push(...r.erros);
      } catch {
        falhas.push(`${arquivo.name}: não foi possível abrir.`);
      }
    }
    setLidas(l => [...l, ...novas]);
    setErros(falhas);
    setOcupado('');
  }

  async function gravar() {
    const falhas = [];
    let feitas = 0;
    setErros([]);
    for (const [i, l] of escolhidas.entries()) {
      setOcupado(`Importando ${i + 1} de ${escolhidas.length}…`);
      const ficha = { ...l.copia.ficha };
      const predio = (l.predio ?? texto(ficha.predio)).trim();
      if (predio) ficha.predio = predio;
      else delete ficha.predio;
      try {
        await importarParaColeta(l.id, { ...l.copia, ficha });
        feitas += 1;
      } catch (e) {
        falhas.push(`${l.nome}: ${e?.code === 'permission-denied' ? 'recusada pelo servidor. As regras do Firebase podem estar desatualizadas.' : 'não foi gravada. Verifique a internet e tente de novo.'}`);
      }
    }
    if (feitas) await onGravadas();
    setErros(falhas);
    setMensagem(feitas ? `${plural(feitas, 'vistoria importada', 'vistorias importadas')}. O JSON e o PDF chegam ao Google Drive aos poucos, a cada 15 minutos.` : '');
    setOcupado('');
  }

  return (
    <main>
      <button type="button" className="texto" disabled={Boolean(ocupado)} onClick={onVoltar}>← Voltar para Vistorias</button>
      <h1 ref={titulo} tabIndex={-1}>Importar vistorias antigas</h1>
      <p>Escolha os arquivos JSON exportados pelo app, um ou vários. Nada é gravado antes de você conferir.</p>
      <p className="apoio">O nome da escola, os nomes de pessoas, as fotos e as observações não saem deste computador.</p>

      <div className="ferramentas">
        <label className="busca">
          Arquivos JSON
          <input type="file" accept=".json,application/json" multiple disabled={Boolean(ocupado)} onChange={ler} />
        </label>
      </div>
      <p role="status" className="apoio">{ocupado || mensagem}</p>
      <div role="alert">{erros.map((e, i) => <p key={i} className="erro">{e}</p>)}</div>

      {linhas.length > 0 && (
        <>
          <div className="tabela" tabIndex={0} role="region" aria-label="Vistorias lidas">
            <table>
              <thead><tr><th>Importar</th><th>Vistoria</th><th>Bloco ou prédio</th><th>Data</th><th>IAA</th><th>Conferir</th></tr></thead>
              <tbody>
                {linhas.map(l => {
                  const { ficha, resultado } = l.copia;
                  return (
                    <tr key={l.id}>
                      <td><input type="checkbox" className="marcar" aria-label={`Importar ${l.nome}`} checked={Boolean(l.escolhida)}
                        disabled={Boolean(l.impede || ocupado)} onChange={e => ajustar(l.id, { escolhida: e.target.checked })} /></td>
                      <td>{l.nome} <small>(só você vê este nome)</small><br /><small>{[ficha.endereco, ficha.cidade].map(texto).filter(Boolean).join(', ') || 'Endereço não informado'}</small></td>
                      <td>{l.impede ? '–' : <input type="text" maxLength={60} aria-label={`Bloco ou prédio de ${l.nome}`} disabled={Boolean(ocupado)}
                        value={l.predio ?? texto(ficha.predio)} onChange={e => ajustar(l.id, { predio: e.target.value })} />}</td>
                      <td>{dataBr(ficha.data) || '–'}</td>
                      <td>{l.impede ? '–' : classificarNota(resultado.nota).notaFormatada}</td>
                      <td>{l.impede ? <strong>{l.impede}</strong> : l.avisos.length ? l.avisos.map(a => <div key={a}>{a}</div>) : 'Completa'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="apoio">Preencha o bloco quando houver mais de um prédio no mesmo endereço. Sem isso, a análise pode contar só o mais recente.</p>
          <div className="ferramentas">
            <button type="button" className="principal" disabled={!escolhidas.length || Boolean(ocupado)} onClick={gravar}>
              {ocupado || `Importar ${plural(escolhidas.length, 'vistoria', 'vistorias')}`}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
