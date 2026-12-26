import { useMemo, useState } from 'react';
import { IconAlertTriangle, IconCheck, IconUpload } from '@tabler/icons-react';
import { dataBr, texto } from './formato';
import { conferir, lerArquivo } from './importacao';
import { importarParaColeta } from './nuvem';
import { Aviso, Botao, Marcar, Nota, Pagina, Passos, Selo } from './pecas';
import { ir } from './rota';
import { useCelular } from './uso';

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Vistorias antigas, em JSON do app: ler, conferir e só então gravar na coleta. */
export default function Importar({ registros, onGravadas }) {
  const [lidas, setLidas] = useState([]);
  const [ajustes, setAjustes] = useState({}); // por vistoria: { escolhida, predio }
  const [erros, setErros] = useState([]);
  const [ocupado, setOcupado] = useState('');
  const [feitas, setFeitas] = useState(0);
  const [sobre, setSobre] = useState(false);
  const celular = useCelular();

  const linhas = useMemo(
    () => conferir(lidas, registros).map(l => ({ ...l, ...(l.impede ? {} : ajustes[l.id]) })),
    [lidas, registros, ajustes],
  );
  const escolhidas = linhas.filter(l => l.escolhida);
  const ajustar = (id, mudanca) => setAjustes(a => ({ ...a, [id]: { ...a[id], ...mudanca } }));

  async function ler(lista) {
    const arquivos = [...lista];
    if (!arquivos.length || ocupado) return;
    setFeitas(0);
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
    let prontas = 0;
    setErros([]);
    for (const [i, l] of escolhidas.entries()) {
      setOcupado(`Importando ${i + 1} de ${escolhidas.length}…`);
      const ficha = { ...l.copia.ficha };
      const predio = (l.predio ?? texto(ficha.predio)).trim();
      if (predio) ficha.predio = predio;
      else delete ficha.predio;
      try {
        await importarParaColeta(l.id, { ...l.copia, ficha });
        prontas += 1;
      } catch (e) {
        falhas.push(`${l.nome}: ${e?.code === 'permission-denied' ? 'recusada pelo servidor. As regras do Firebase podem estar desatualizadas.' : 'não foi gravada. Verifique a internet e tente de novo.'}`);
      }
    }
    if (prontas) await onGravadas();
    setErros(falhas);
    setFeitas(prontas);
    setOcupado('');
  }

  function recomecar() {
    setLidas([]);
    setAjustes({});
    setErros([]);
    setFeitas(0);
  }

  const passo = feitas ? 2 : linhas.length ? 1 : 0;
  const marcada = l => ({ checked: Boolean(l.escolhida), disabled: Boolean(l.impede || ocupado), onChange: e => ajustar(l.id, { escolhida: e.target.checked }) });
  const onde = l => [l.copia.ficha.endereco, l.copia.ficha.cidade].map(texto).filter(Boolean).join(', ') || 'Endereço não informado';
  const predio = l => <input type="text" maxLength={60} placeholder="Se houver mais de um" aria-label={`Bloco ou prédio de ${l.nome}`} disabled={Boolean(ocupado)} value={l.predio ?? texto(l.copia.ficha.predio)} onChange={e => ajustar(l.id, { predio: e.target.value })} />;
  const situacao = l => (l.impede ? <><Selo>Não entra</Selo><small>{l.impede}</small></>
    : l.avisos.length ? <><Selo tom="am">Conferir</Selo>{l.avisos.map(a => <small key={a}>{a}</small>)}</>
      : <Selo tom="verde" icone={IconCheck}>Completa</Selo>);
  const importar = <Botao tipo="principal" disabled={!escolhidas.length || Boolean(ocupado)} onClick={gravar}>{ocupado || `Importar ${plural(escolhidas.length, 'vistoria', 'vistorias')}`}</Botao>;
  const recomecarBotao = <Botao disabled={Boolean(ocupado)} onClick={recomecar}>Voltar</Botao>;

  return (
    <Pagina titulo="Importar vistorias antigas" volta={{ para: ['vistorias'], nome: 'Vistorias' }} rodape={passo === 1 ? <>{recomecarBotao}{importar}</> : null}>
      <Passos nomes={['Escolher', 'Conferir', 'Pronto']} atual={passo} />
      <p role="status" className="so-leitor">{ocupado}</p>
      <div role="alert" className={erros.length ? 'campos' : 'so-leitor'}>{erros.map((e, i) => <Aviso key={i} tom="verm" icone={IconAlertTriangle}>{e}</Aviso>)}</div>

      {passo === 0 && (
        <>
          <div className={sobre ? 'soltar sobre' : 'soltar'}
            onDragOver={e => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)}
            onDrop={e => { e.preventDefault(); setSobre(false); ler(e.dataTransfer.files); }}>
            <IconUpload size={40} aria-hidden="true" />
            <h2>{celular ? 'Escolha os arquivos JSON' : 'Arraste os arquivos JSON para cá'}</h2>
            <p>São os que o app exporta. Pode escolher vários de uma vez.</p>
            <label className="botao-arquivo"><input type="file" className="so-leitor" accept=".json,application/json" multiple disabled={Boolean(ocupado)} onChange={e => { ler(e.target.files); e.target.value = ''; }} />{ocupado || 'Escolher arquivos'}</label>
          </div>
          <Aviso tom="verde" icone={IconCheck}><strong>O que fica só neste aparelho:</strong> nome da escola, nomes de pessoas, fotos e observações.</Aviso>
        </>
      )}

      {passo === 1 && (
        <>
          {celular ? linhas.map(l => (
            <section key={l.id} className="bloco">
              {l.impede ? <h3>{l.nome}</h3> : <Marcar {...marcada(l)}><strong>{l.nome}</strong></Marcar>}
              <p className="apoio">{onde(l)}{dataBr(l.copia.ficha.data) && ` · ${dataBr(l.copia.ficha.data)}`}</p>
              <div className="selos">{!l.impede && <Nota nota={l.copia.resultado.nota} />}{situacao(l)}</div>
              {!l.impede && <div className="campo"><span className="rotulo" aria-hidden="true">Bloco ou prédio</span>{predio(l)}</div>}
            </section>
          )) : (
            <div className="bloco rente">
              <table className="t">
                <thead><tr><th scope="col">Vistoria</th><th scope="col">Data</th><th scope="col">IAA</th><th scope="col">Bloco ou prédio</th><th scope="col">Situação</th></tr></thead>
                <tbody>
                  {linhas.map(l => (
                    <tr key={l.id}>
                      <th scope="row"><Marcar {...marcada(l)}><strong>{l.nome}</strong><br /><small>{onde(l)}</small></Marcar></th>
                      <td>{dataBr(l.copia.ficha.data) || '–'}</td>
                      <td>{l.impede ? '–' : <Nota nota={l.copia.resultado.nota} nome={false} />}</td>
                      <td>{l.impede ? '–' : predio(l)}</td>
                      <td><div className="selos">{situacao(l)}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="apoio">Preencha o bloco se houver mais de um prédio no mesmo endereço. Sem isso, a análise pode contar só a mais recente. O nome da escola aparece só para você.</p>
          {!celular && <div className="linha-botoes">{recomecarBotao}{importar}</div>}
        </>
      )}

      {passo === 2 && (
        <section className="bloco pronto">
          <IconCheck size={44} aria-hidden="true" />
          <h2 role="status">{plural(feitas, 'vistoria importada', 'vistorias importadas')}</h2>
          <p>Já {feitas === 1 ? 'conta' : 'contam'} na análise. O JSON e o PDF chegam ao Google Drive aos poucos, a cada 15 minutos.</p>
          <div className="linha-botoes"><Botao tipo="principal" onClick={() => ir('vistorias')}>Ver vistorias</Botao><Botao onClick={recomecar}>Importar mais</Botao></div>
        </section>
      )}
    </Pagina>
  );
}
