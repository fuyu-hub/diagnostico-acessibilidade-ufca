# Caminho Acessível

Repositório da aplicação web desenvolvida no âmbito do Projeto de Extensão Universitária **"Diagnóstico das condições de acessibilidade em estabelecimentos públicos de ensino da cidade de Juazeiro do Norte/CE"** (Código: PJ180-2026), vinculado à Universidade Federal do Cariri (UFCA).

## Sobre o Projeto

O projeto tem como objetivo central analisar as condições gerais de acessibilidade espacial e arquitetônica em instituições públicas de ensino no município de Juazeiro do Norte (CE), subsidiando gestores públicos e direções escolares com diagnósticos técnicos que orientem a eliminação de barreiras arquitetônicas e a implementação dos princípios do desenho universal.

A aplicação digital operacionaliza o levantamento de dados em vistorias *in loco*, permitindo a coleta estruturada de evidências técnicas, anotações de campo, registros fotográficos e o cômputo automatizado do Índice de Avaliação de Acessibilidade (IAA).

### Referencial Normativo e Legal

- **ABNT NBR 9050:2020**: Acessibilidade a edificações, mobiliário, espaços e equipamentos urbanos.
- **Lei Federal nº 10.098/2000**: Normas gerais e critérios básicos para a promoção da acessibilidade.
- **Constituição da República Federativa do Brasil (1988)**: Garantia dos direitos fundamentais à educação e ao livre deslocamento.

## Funcionalidades da Aplicação

- Roteiro estruturado de checklist com divisão por setores espaciais (acesso, circulação, sanitários, mobiliário, etc.);
- Perguntas de triagem contextual com encadeamento automático de itens não aplicáveis (N/A);
- Registro de conformidades, não conformidades, observações técnicas e registro fotográfico de apoio;
- Cálculo do Índice de Avaliação de Acessibilidade (IAA), discriminado por seção e índice consolidado;
- Vistoria em grupo, com vários aparelhos preenchendo a mesma vistoria;
- Funcionamento sem internet, com relatórios em PDF e planilha;
- Interface responsiva orientada à utilização em campo por meio de dispositivos móveis, tablets ou computadores;
- Painel da equipe, em site separado, com a análise geral, as vistorias recebidas e a edição do checklist.

## Materiais de apoio

O projeto inclui também um **Guia de vistoria**, para quem usa o aplicativo, e uma **Cartilha de acessibilidade**, para as escolas. Os dois estão em revisão pela equipe e ainda não fazem parte deste repositório.

## Instruções de Instalação e Execução

### Pré-requisitos
- Node.js 22.12 ou superior
- Gerenciador de pacotes npm

### Procedimento

1. Clonar o repositório:
```bash
git clone https://github.com/fuyu-hub/diagnostico-acessibilidade-ufca.git
cd diagnostico-acessibilidade-ufca
```

2. Instalar as dependências do projeto:
```bash
npm install
```

3. Iniciar o servidor local de desenvolvimento:
```bash
npm run dev
```

4. Compilar para distribuição em produção:
```bash
npm run build
```

## Versões e atualização do app

A versão fica só no campo `version` do `package.json` e aparece na tela Sobre e nos backups. Para lançar uma versão:

```bash
npm version patch --no-git-tag-version
```

Use `patch` para correções e conteúdo, `minor` para funções novas e `major` para mudanças grandes. Quem está com o app instalado recebe a versão assim: o app baixa os arquivos novos em segundo plano e, na próxima troca de tela, grava o que está pendente e recarrega. Vistorias, fotos e preferências não são apagadas, porque ficam no IndexedDB e no `localStorage`, fora do cache de arquivos. Mudanças no formato dos dados continuam passando por `src/dados/migracoes.js`.

## Manuais

- [Manual do avaliador](docs/manual-do-avaliador.md)
- [Manual do painel da equipe](docs/manual-do-painel.md)
- [Se algo der errado](docs/se-algo-der-errado.md)
- Instalação: [painel](painel/LEIAME.md) e [cópia no Google Drive](scripts/drive/LEIAME.md)

## Dados institucionais

- **Instituição proponente**: Universidade Federal do Cariri (UFCA)
- **Unidade acadêmica**: Centro de Ciências e Tecnologia (CCT)
- **Edital**: Edital 03/2025/PROEX (Projetos Ampla Concorrência 2026)
- **Área do conhecimento (CNPq)**: Engenharias / Direitos Humanos e Justiça

## Créditos

| Função | Nome |
|---|---|
| Criação e coordenação do projeto | Profa. Antônia Fabiana Marques Almeida |
| Coordenação adjunta | Prof. Marcos José Timbó Lima Gomes |
| Estudantes de Engenharia Civil | Camilo Erdos Viana da Silva, Danilo Ferreira da Silva, Samuel Sousa Santos e Wanessa Rodrigues Marques |
| Criação do aplicativo e ilustrações | Samuel Sousa Santos |

Os mesmos créditos aparecem na tela **Sobre** do aplicativo (`src/telas/Sobre.jsx`). Ao mudar um, mude o outro.
