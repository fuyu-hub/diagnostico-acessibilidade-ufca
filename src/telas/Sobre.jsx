import { IconMail } from '@tabler/icons-react';
import TermoPesquisa from '../componentes/TermoPesquisa';
import Topbar from '../componentes/Topbar';
import { checklistAtual } from '../dados/checklist';
import { VERSAO_APP } from '../utilitarios/versaoApp';
import styles from './Sobre.module.css';

const CONTATO = 'sousa.samuel@aluno.ufca.edu.br';

const ALFABETIZACAO = [
  { grupo: 'Com deficiência', valor: 29.6, destaque: true },
  { grupo: 'Sem deficiência', valor: 7.5 },
];

const ETAPAS = [
  ['Estudo', 'Leitura da NBR 9050, da legislação e de outros checklists e laudos de acessibilidade.'],
  ['Checklist', 'As exigências da norma viraram perguntas diretas, na ordem em que se percorre o prédio.'],
  ['Teste em campo', 'Primeiras aplicações nos blocos A, I e M da UFCA, em Juazeiro do Norte.'],
  ['Aplicativo', 'Carregar um notebook atrapalhava a vistoria. O checklist passou para o celular, com ilustrações e uso sem internet.'],
  ['Divulgação', 'Trabalho apresentado na 3ª Semana de Ensino, Pesquisa, Extensão e Cultura (SEPEC) da UFCA, em novembro de 2026.'],
  ['Escolas', 'As vistorias chegam às escolas públicas do município.'],
];

const EQUIPE = [
  ['Criação e coordenação do projeto', ['Profa. Antônia Fabiana Marques Almeida']],
  ['Coordenação adjunta', ['Prof. Marcos José Timbó Lima Gomes']],
  ['Estudantes de Engenharia Civil', ['Camilo Erdos Viana da Silva', 'Danilo Ferreira da Silva', 'Samuel Sousa Santos', 'Wanessa Rodrigues Marques']],
  ['Criação do aplicativo e ilustrações', ['Samuel Sousa Santos']],
];

const REFERENCIAS = [
  'ABNT. NBR 9050: Acessibilidade a edificações, mobiliário, espaços e equipamentos urbanos. Rio de Janeiro, 2020.',
  'BRASIL. Constituição da República Federativa do Brasil, arts. 205 e 206. Brasília, 1988.',
  'BRASIL. Lei nº 13.146, de 6 de julho de 2015. Estatuto da Pessoa com Deficiência.',
  'IBGE. Censo Demográfico 2022. Tabela 10135: taxa de analfabetismo por existência de deficiência. SIDRA.',
];

export default function Sobre() {
  const { ITENS_TECNICOS, SECOES } = checklistAtual();

  return (
    <div className="app-shell">
      <Topbar titulo="Sobre" voltar="/" />
      <main className="tela-body" style={{ padding: '24px 20px 48px' }}>
        <div className={styles.container}>
          <header className={styles.abertura}>
            <img src="/favicon.svg" alt="" width="64" height="64" />
            <p className={styles.nome}>Caminho Acessível</p>
            <h2 className={styles.frase}>Chegar, entrar e circular com autonomia também faz parte do direito à educação.</h2>
            <p>
              O Caminho Acessível é um aplicativo para avaliar a acessibilidade de escolas e universidades públicas.
              Ele guia a vistoria com {ITENS_TECNICOS.length} perguntas em {SECOES.length} categorias, com base na
              NBR 9050:2020, e mostra onde estão as barreiras.
            </p>
          </header>

          <section>
            <h2 className={styles.titulo}>Por que isso importa</h2>
            <p>Em Juazeiro do Norte, a taxa de analfabetismo entre pessoas com deficiência é quase quatro vezes a das demais.</p>
            <dl className={styles.comparacao}>
              {ALFABETIZACAO.map(({ grupo, valor, destaque }) => (
                <div key={grupo}>
                  <dt>{grupo}</dt>
                  <dd>
                    <strong>{String(valor).replace('.', ',')}%</strong>
                    <span className={styles.trilho} aria-hidden="true">
                      <span className={destaque ? styles.barraDestaque : styles.barra} style={{ width: `${(valor / 30) * 100}%` }} />
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className={styles.fonte}>Pessoas de 15 anos ou mais que não sabem ler e escrever. Fonte: IBGE, Censo 2022.</p>
            <p>
              A acessibilidade não serve só a quem tem deficiência. Pessoas idosas, gestantes, quem está com criança
              de colo ou se recupera de um acidente também dependem dela.
            </p>
          </section>

          <section>
            <h2 className={styles.titulo}>O projeto</h2>
            <p>
              O aplicativo nasceu no projeto de extensão <strong>Diagnóstico das condições de acessibilidade em
              estabelecimentos públicos de ensino da cidade de Juazeiro do Norte/CE</strong>, criado pela professora
              Antônia Fabiana Marques Almeida e vinculado ao Centro de Ciências e Tecnologia da Universidade Federal
              do Cariri (UFCA).
            </p>
            <p>
              O objetivo é dar às direções e aos gestores um diagnóstico claro, que ajude a decidir o que corrigir
              primeiro. O resultado orienta, mas não substitui um laudo técnico.
            </p>
            <p className={styles.fonte}>
              Código PJ180-2026. Contribui com os Objetivos de Desenvolvimento Sustentável 4 (educação de qualidade),
              10 (redução das desigualdades) e 16 (paz, justiça e instituições eficazes).
            </p>
          </section>

          <section>
            <h2 className={styles.titulo}>Como chegamos até aqui</h2>
            <ol className={styles.etapas}>
              {ETAPAS.map(([nome, texto]) => (
                <li key={nome}>
                  <h3>{nome}</h3>
                  <p>{texto}</p>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h2 className={styles.titulo}>Quem faz</h2>
            <dl className={styles.equipe}>
              {EQUIPE.map(([papel, nomes]) => (
                <div key={papel}>
                  <dt>{papel}</dt>
                  {nomes.map(nome => <dd key={nome}>{nome}</dd>)}
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2 className={styles.titulo}>Fale com a gente</h2>
            <p>Encontrou um erro ou tem uma sugestão? Escreva para:</p>
            <a className={styles.contato} href={`mailto:${CONTATO}`}>
              <IconMail size={20} aria-hidden="true" />
              <span>{CONTATO}</span>
            </a>
          </section>

          <section>
            <h2 className={styles.titulo}>Mais informações</h2>
            <TermoPesquisa className={styles.detalhes} />
            <details className={styles.detalhes}>
              <summary>Ver as referências</summary>
              <ul>{REFERENCIAS.map(r => <li key={r}>{r}</li>)}</ul>
            </details>
          </section>

          <p className={styles.fonte}>Caminho Acessível, versão {VERSAO_APP}</p>
        </div>
      </main>
    </div>
  );
}
