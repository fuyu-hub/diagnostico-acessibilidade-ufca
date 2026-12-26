import { useState } from 'react';
import { IconAlertTriangle, IconArrowBackUp, IconCheck, IconHistory, IconPencil } from '@tabler/icons-react';
import { juntarHistorico, proximaVersao } from '../edicao';
import { dataBr } from '../formato';
import { Aviso, Botao, Pagina, Selo } from '../pecas';
import { ir } from '../rota';
import { usePerguntar } from '../uso';
import Mudancas from './Mudancas';
import { mensagemDeFalha, publicarConteudo } from './publicacao';

const partes = v => v.versao.split('.').map(Number);
const daNova = (a, b) => partes(b)[0] - partes(a)[0] || partes(b)[1] - partes(a)[1];

/** Versões publicadas. Voltar a uma delas publica o mesmo conteúdo com um número novo. */
export default function Versoes({ rascunho, mudancas, aberta, alvo, topo, onPublicada }) {
  const { carga, conteudo: emEdicao, existe } = rascunho;
  const perguntar = usePerguntar();
  const [ocupado, setOcupado] = useState('');
  const [erro, setErro] = useState('');
  const atual = carga.atual ?? '1.0';
  const nova = proximaVersao(carga.versoes.map(v => v.versao));
  const lista = [...carga.versoes].sort(daNova);

  const k = lista.findIndex(v => v.versao === aberta);
  if (k >= 0 && lista[k + 1]) {
    const v = lista[k];
    return (
      <Mudancas titulo={`Versão ${v.versao}`} sub={[v.publicadaEm && `Publicada em ${dataBr(v.publicadaEm)}`, `comparada com a ${lista[k + 1].versao}`].filter(Boolean).join(', ')}
        volta={{ para: ['checklist', 'versoes'], nome: 'Versões' }} antes={lista[k + 1].conteudo} depois={v.conteudo} base={lista[k + 1].versao}
        caminho={['checklist', 'versoes', v.versao]} alvo={alvo} vazio="O conteúdo é igual ao da versão anterior." />
    );
  }

  async function voltarPara(v) {
    const ok = await perguntar({
      titulo: `Voltar à versão ${v.versao}?`,
      texto: [`O conteúdo dela é publicado agora, como versão ${nova}, para as vistorias novas.`, existe || emEdicao !== carga.publicado ? 'O seu rascunho é mantido, e nenhuma versão é apagada.' : 'Nenhuma versão é apagada.'],
      confirmar: `Publicar como ${nova}`,
    });
    if (!ok) return;
    setOcupado(v.versao);
    setErro('');
    try {
      const conteudo = juntarHistorico(v.conteudo, carga.versoes.map(x => x.conteudo));
      await onPublicada(await publicarConteudo({ conteudo, resumo: `Voltou ao conteúdo da versão ${v.versao}.`, carga, apagarRascunho: false }));
    } catch (err) {
      setErro(mensagemDeFalha(err));
      setOcupado('');
    }
  }

  return (
    <Pagina titulo="Versões" sub="Tudo o que já foi publicado" volta={{ para: ['checklist'], nome: 'Checklist' }}>
      {topo}
      <div role="alert" className={erro ? undefined : 'so-leitor'}>{erro && <Aviso tom="verm" icone={IconAlertTriangle}>{erro}</Aviso>}</div>
      {mudancas.length > 0 && (
        <Aviso tom="azul" icone={IconPencil} acao={<Botao onClick={() => ir('checklist', 'mudancas')}>Ver o que mudou</Botao>}>
          <strong>Versão {nova} em rascunho</strong>, com {mudancas.length} {mudancas.length === 1 ? 'mudança' : 'mudanças'}.
        </Aviso>
      )}
      {lista.map((v, i) => (
        <section key={v.versao} className="bloco">
          <div className="linha-acao" style={{ padding: 0 }}>
            <div>
              <div className="selos"><h2>Versão {v.versao}</h2>{v.versao === atual && <Selo tom="verde" icone={IconCheck}>Nos apps agora</Selo>}<small>{v.publicadaEm ? dataBr(v.publicadaEm) : 'Veio com o app'}</small></div>
              <p style={{ whiteSpace: 'pre-line' }}>{v.resumo}</p>
            </div>
            {lista[i + 1] && <Botao icone={IconHistory} onClick={() => ir('checklist', 'versoes', v.versao)}>Ver o que mudou</Botao>}
            {v.versao !== atual && <Botao icone={IconArrowBackUp} disabled={Boolean(ocupado)} onClick={() => voltarPara(v)}>{ocupado === v.versao ? 'Publicando…' : 'Voltar a esta'}</Botao>}
          </div>
        </section>
      ))}
    </Pagina>
  );
}
