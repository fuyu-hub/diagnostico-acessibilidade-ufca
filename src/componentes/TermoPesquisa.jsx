import { VERSAO_TERMO } from '../dados/consentimento';

// RASCUNHO do termo, aguardando revisão da coordenação e do encarregado de dados da UFCA
// (Escopo 09, pendências P3 e P4): base legal, prazo de guarda e canal de contato.
// Mudança relevante no texto exige subir VERSAO_TERMO, para pedir o aceite de novo.

export const RESUMO_PESQUISA =
  'O app envia à equipe do projeto uma cópia da vistoria, com as respostas e o endereço do local, para pesquisa sobre acessibilidade nas escolas. Fotos, observações, nome da escola e nomes de pessoas não entram nessa cópia.';

/** Termo completo, recolhido em "Ler o termo completo". */
export default function TermoPesquisa({ className }) {
  return (
    <details className={className}>
      <summary>Ler o termo completo</summary>
      <div>
        <p><strong>Termo de privacidade e uso de dados</strong>, conforme a Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018).</p>
        <p><strong>Quem é responsável:</strong> a Universidade Federal do Cariri (UFCA), por meio do projeto de extensão Caminho Acessível.</p>
        <p><strong>O que é enviado para a pesquisa:</strong> as respostas do checklist, a triagem e a nota; o endereço, o bloco ou prédio, o bairro e a cidade; a data e o horário da vistoria; a rede e o nível de ensino, o número de alunos e de pavimentos e o ano de construção; o andamento do preenchimento (quantos itens foram respondidos e as datas de início e da última alteração); a versão do app e um código aleatório do aparelho.</p>
        <p><strong>O que não é enviado para a pesquisa:</strong> fotos, observações, nome da escola e nomes de pessoas. O endereço pode permitir identificar a escola. Nos campos de endereço e de bloco, não escreva nomes de pessoas nem o da escola.</p>
        <p><strong>Vistoria em grupo:</strong> se você usar essa função, o nome que digitar, as respostas, as observações e a ficha da escola ficam no servidor e são vistos por quem participa do grupo. As fotos não vão para o servidor. Grupos parados há mais de 6 meses são apagados de lá; a vistoria continua nos aparelhos.</p>
        <p><strong>Para quê:</strong> estudar a acessibilidade das escolas e apoiar melhorias. Os dados não são vendidos nem usados para publicidade, e os resultados publicados não identificam pessoas.</p>
        <p><strong>Base legal:</strong> realização de estudos por órgão de pesquisa, com anonimização sempre que possível (art. 7º, IV, da LGPD).</p>
        <p><strong>Termos anteriores:</strong> vistorias criadas com um termo anterior enviam só o que ele previa.</p>
        <p><strong>Onde fica e quem acessa:</strong> no Google Firebase e em uma pasta restrita do Google Drive, em JSON e PDF, com acesso só da equipe do projeto. O Google guarda os dados em nome do projeto e pode usar servidores fora do Brasil.</p>
        <p><strong>Por quanto tempo:</strong> enquanto durarem o projeto e a pesquisa. Depois, os dados são apagados ou mantidos sem identificação.</p>
        <p><strong>Seus direitos:</strong> você pode pedir confirmação do uso, acesso, correção ou exclusão dos seus dados, opor-se ao uso e reclamar à Autoridade Nacional de Proteção de Dados (ANPD). Fale com a coordenação do projeto ou com o encarregado de dados da UFCA e informe o endereço e a data da vistoria.</p>
        <p><strong>Envio obrigatório:</strong> faz parte do uso do app. Se não concordar, não use o app para fazer vistorias.</p>
        <p>Versão {VERSAO_TERMO} do termo.</p>
      </div>
    </details>
  );
}
