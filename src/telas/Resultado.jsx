import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import {
  IconRefresh, IconArrowLeft,
  IconDashboard, IconAlertTriangle, IconAlertCircle
} from '@tabler/icons-react';
import { useVistoria } from '../contexto/VistoriaContext';
import { checklistDaVistoria } from '../dados/checklist';
import { calcularIndiceItens, FAIXAS_INDICE } from '../dados/classificacao';
import Topbar from '../componentes/Topbar';
import { useNavegacao } from '../utilitarios/navegacao';
import styles from './Resultado.module.css';

export default function Resultado() {
  const { id } = useParams();
  const { navegar } = useNavegacao();
  const { getVistoria, atualizarVistoria, carregando } = useVistoria();
  const vistoria = getVistoria(id);
  const { SECOES, ITENS_POR_SECAO, ITENS_TECNICOS } = checklistDaVistoria(vistoria);

  const respostas = vistoria?.respostas || {};

  // Índice Geral consolidado
  const indiceGeral = calcularIndiceItens(ITENS_TECNICOS, respostas);
  const { classificacao: classGeral } = indiceGeral;

  // Índices por seção
  const indicesPorSecao = SECOES.map(s => {
    const itensSecao = (ITENS_POR_SECAO[s.id] || []).filter(i => i.tipo === 'tecnico');
    const ind = calcularIndiceItens(itensSecao, respostas);
    return {
      ...s,
      ...ind,
    };
  });

  const totalContaveis = ITENS_TECNICOS.length;
  const respondidosCount = ITENS_TECNICOS.filter(i => respostas[i.id]?.valor).length;
  const ehParcial = respondidosCount < totalContaveis;

  // Persiste snapshot auditável para defensabilidade metodológica acadêmica (§2.2 e §7.3)
  useEffect(() => {
    if (!vistoria) return;
    const snapCalculado = {
      calculadoEm: new Date().toISOString(),
      versaoClassificacao: '1.0',
      parcial: ehParcial,
      percentualConformidade: indiceGeral.pct || 0,
      itensRespondidos: respondidosCount,
      itensAplicaveis: totalContaveis,
      nota: indiceGeral.nota,
      rotulo: classGeral.rotulo,
    };

    const snapAnterior = vistoria.resultadoSnapshot;
    if (
      !snapAnterior ||
      snapAnterior.parcial !== ehParcial ||
      snapAnterior.itensRespondidos !== respondidosCount ||
      snapAnterior.percentualConformidade !== (indiceGeral.pct || 0)
    ) {
      atualizarVistoria(id, { resultadoSnapshot: snapCalculado });
    }
  }, [id, vistoria, ehParcial, respondidosCount, totalContaveis, indiceGeral.pct, indiceGeral.nota, classGeral.rotulo, atualizarVistoria]);

  if (!vistoria) {
    if (carregando) {
      return (
        <div className="app-shell">
          <Topbar titulo="Carregando..." voltar="/" />
          <div className="tela-body" style={{ padding: '32px 20px', textAlign: 'center' }}>
            <p style={{ color: 'var(--text-secondary)' }}>Calculando resultados...</p>
          </div>
        </div>
      );
    }
    return (
      <div className="app-shell">
        <Topbar titulo="Vistoria não encontrada" voltar="/" />
        <div className="tela-body" style={{ padding: '48px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <IconAlertCircle size={56} color="var(--text-muted)" style={{ opacity: 0.6, marginBottom: 16 }} />
          <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: 8, color: 'var(--text-strong)' }}>
            Vistoria não encontrada
          </h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 24, maxWidth: 360, lineHeight: 1.5 }}>
            A vistoria solicitada não foi encontrada ou foi removida deste dispositivo.
          </p>
          <button
            type="button"
            className="btn-nav primario"
            style={{ maxWidth: 260 }}
            onClick={() => navegar('/')}
          >
            Voltar ao Início
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Topbar titulo="Resultado do Diagnóstico" inicio />

      <main className="tela-body" style={{ padding: '24px 20px 48px' }}>
        <div className={styles.container}>
          <div className={styles.cabecalho}>
            <h2 className={styles.titulo}>{vistoria.nome}</h2>
            <p className={styles.subtitulo}>
              {vistoria.predio ? `${vistoria.predio}, ` : ''}{vistoria.bairro ? `${vistoria.bairro}, ` : ''}{vistoria.cidade || 'Local não informado'} · {vistoria.data ? vistoria.data.split('-').reverse().join('/') : 'Data não informada'}
            </p>
          </div>

          {ehParcial && (
            <div
              role="status"
              aria-live="polite"
              style={{
                background: 'rgba(234, 179, 8, 0.12)',
                border: '1.5px solid rgba(234, 179, 8, 0.35)',
                borderRadius: 14,
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                color: 'var(--text-warning)',
                fontSize: '0.86rem',
                lineHeight: 1.5,
              }}
            >
              <IconAlertTriangle size={24} style={{ flexShrink: 0 }} />
              <div>
                <strong>Prévia / Resultado Parcial:</strong> Este índice reflete os {respondidosCount} itens respondidos até o momento (de {totalContaveis} exigências técnicas). A classificação definitiva será consolidada após o preenchimento integral.
              </div>
            </div>
          )}

          {/* Card Destaque Nota Geral */}
          <section
            className={styles.cardNotaGeral}
            role="region"
            aria-label={`Índice de Avaliação de Acessibilidade Geral: nota ${classGeral.notaFormatada}, classificação ${classGeral.rotulo}`}
          >
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 600 }}>
              Índice de Avaliação de Acessibilidade (IAA) Geral {ehParcial ? '· Prévia' : ''}
            </span>

            <div className={styles.notaGeralValor} style={{ color: classGeral.corNota || classGeral.cor }}>
              {classGeral.notaFormatada}
            </div>

            <span
              className={styles.badgeClassificacaoGeral}
              style={{
                color: classGeral.cor,
                background: classGeral.bg,
                borderColor: classGeral.borda,
              }}
            >
              {ehParcial ? `${classGeral.rotulo} · PRÉVIA` : classGeral.rotulo}
            </span>

            {/* Cards de contagem */}
            <div className={styles.gridContagem} role="group" aria-label="Resumo de conformidade dos itens">
              <div className={styles.statCardResumo} aria-label={`${indiceGeral.conf} itens conformes`}>
                <div className={styles.statValResumo} style={{ color: 'var(--text-success)' }}>{indiceGeral.conf}</div>
                <div className={styles.statLblResumo}>Conformes</div>
              </div>
              <div className={styles.statCardResumo} aria-label={`${indiceGeral.nc} itens não conformes`}>
                <div className={styles.statValResumo} style={{ color: 'var(--text-danger)' }}>{indiceGeral.nc}</div>
                <div className={styles.statLblResumo}>Não conf.</div>
              </div>
              <div className={styles.statCardResumo} aria-label={`${indiceGeral.na} itens não aplicáveis`}>
                <div className={styles.statValResumo} style={{ color: 'var(--text-na, var(--text-muted))' }}>{indiceGeral.na}</div>
                <div className={styles.statLblResumo}>N/A</div>
              </div>
            </div>
          </section>

          {/* Tabela Oficial de Interpretação do Índice (Imagem 2) */}
          <section className={styles.cardTabelaInterpretacao} aria-labelledby="titulo-tabela-interpretacao">
            <h3 id="titulo-tabela-interpretacao" className={styles.tabelaTitulo}>Interpretação do Índice</h3>
            <div className={styles.tabelaGrid} role="table" aria-label="Tabela de faixas de classificação do Índice de Acessibilidade">
              <div role="row" className="sr-only">
                <span role="columnheader">Faixa percentual</span>
                <span role="columnheader">Classificação</span>
              </div>
              {FAIXAS_INDICE.map(faixa => {
                const ehFaixaAtual = faixa.rotulo === classGeral.rotulo;
                return (
                  <div
                    key={faixa.rotulo}
                    className={styles.tabelaLinha}
                    role="row"
                    aria-current={ehFaixaAtual ? 'true' : undefined}
                    aria-label={`${faixa.faixaTexto}: ${faixa.rotulo}${ehFaixaAtual ? ' (Faixa obtida nesta vistoria)' : ''}`}
                    style={{
                      background: ehFaixaAtual ? faixa.bg : 'transparent',
                    }}
                  >
                    <div className={styles.tabelaFaixa} role="cell">
                      <span className={styles.tabelaDot} style={{ background: faixa.dot || faixa.cor }} />
                      <span>{faixa.faixaTexto}</span>
                    </div>
                    <div role="cell" className={styles.tabelaDescricaoWrapper}>
                      <span className={styles.tabelaRotulo} style={{ color: faixa.cor }}>
                        {faixa.rotulo}
                      </span>
                      <span className={styles.tabelaDescTexto}>
                        {faixa.descricao}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Índice por Seção */}
          <section className={styles.cardSecoesContainer} aria-labelledby="titulo-secoes-resultado">
            <p id="titulo-secoes-resultado" className="label-secao" style={{ marginBottom: 14 }}>
              Índice por Seção de Acessibilidade
            </p>
            <div className={styles.gridSecoesResultado}>
              {indicesPorSecao.map(s => (
                <div
                  key={s.id}
                  className={styles.cardSecaoResultado}
                  role="article"
                  aria-label={`Seção ${s.nome}: nota ${s.classificacao.notaFormatada}, classificação ${s.classificacao.rotulo}`}
                >
                  <span className={styles.nomeSecao}>{s.nome}</span>
                  <div className={styles.badgeSecao} style={{ color: s.total > 0 ? s.classificacao.cor : 'var(--text-muted)' }}>
                    <span className={styles.notaSecaoValor}>{s.total > 0 ? s.classificacao.notaFormatada : 'Pendente'}</span>
                    {s.total > 0 ? (
                      <span className={styles.notaSecaoRotulo}>{s.classificacao.rotulo}</span>
                    ) : (
                      <span className={styles.notaSecaoRotulo} style={{ color: 'var(--text-muted)' }}>Sem respostas</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className={styles.botoesWrap}>
            <button className="btn-nav primario" onClick={() => navegar(`/vistoria/${id}`)}>
              <IconDashboard size={18} /> Painel da Vistoria e Ficha
            </button>

            <button className="btn-nav" onClick={() => navegar(`/checklist/${id}/itens`)}>
              <IconRefresh size={18} /> Revisar seções
            </button>

            <button
              className="btn-nav"
              style={{ border: 'none', color: 'var(--text-secondary)' }}
              onClick={() => navegar('/')}
            >
              <IconArrowLeft size={18} /> Voltar ao Início
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
