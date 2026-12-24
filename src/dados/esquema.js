import { z } from 'zod';

const CamposResposta = {
  resposta: z.enum(['conforme', 'nao_conforme', 'nao_aplica']).nullable(),
  observacao: z.string().default(''),
  foto: z.string().nullable().optional(),
  fotos: z.array(z.string()).optional(),
  automatico: z.boolean().optional(),
  origemTriagem: z.number().int().optional(),
  // Carimbos da mescla entre aparelhos (Escopo 09). Respostas antigas não os têm.
  atualizadaEm: z.string().optional(), // quando a resposta foi dada
  autor: z.string().optional(), // id do aparelho ou participante que respondeu
  base: z.string().optional(), // carimbo mais recente que quem respondeu tinha na tela
};

// Resposta dada ao mesmo tempo por outra pessoa, guardada até alguém decidir. Sem fotos:
// as fotos de todas ficam na resposta principal.
export const RespostaAlternativa = z.object(CamposResposta);

export const RespostaCriterio = z.object({
  ...CamposResposta,
  alternativas: z.array(RespostaAlternativa).optional(),
});

// Sem registro de aceite, a vistoria nunca é enviada à pesquisa (Escopo 09, Etapa 2)
export const Consentimento = z.object({
  aceito: z.boolean().default(false),
  versaoTermo: z.string().default('1.0'),
  dataAceite: z.string().nullable().default(null),
});

export const FichaInstituicao = z.object({
  nome: z.string().default(''),
  cidade: z.string().default(''),
  endereco: z.string().default(''),
  predio: z.string().default(''), // bloco ou prédio, quando há mais de um no endereço
  bairro: z.string().default(''),
  rede: z.string().default(''),
  nivelEnsino: z.union([z.string(), z.array(z.string())]).default([]),
  numAlunos: z.string().default(''),
  numPavimentos: z.string().default('1'),
  anoConstrucao: z.string().default(''),
  data: z.string().default(''),
  dataTermino: z.string().default(''),
  horarioInicio: z.string().default(''),
  horarioTermino: z.string().default(''),
  avaliadores: z.array(z.string()).default([]),
  idLegado: z.string().optional(),
}).passthrough().default({});

export const Triagem = z.object({
  nivelEnsino: z.enum(['infantil', 'fundamental', 'medio', 'superior', 'nao_aplicavel']).default('nao_aplicavel'),
  respostas: z.record(z.string(), z.boolean()).default({}),
});

export const SnapshotResultado = z.object({
  calculadoEm: z.string(),
  versaoClassificacao: z.string(),
  parcial: z.boolean(),
  percentualConformidade: z.number().min(0).max(100),
  itensRespondidos: z.number().int(),
  itensAplicaveis: z.number().int(),
  nota: z.number().nullable().optional(),
  rotulo: z.string().optional(),
});

// Vistoria em grupo (Escopo 09): o código é o segredo do link
export const GrupoVistoria = z.object({
  codigo: z.string().min(22),
  nome: z.string(),
  papel: z.enum(['responsavel', 'participante']),
  entrouEm: z.string(),
  // Quem compartilhou fechou o grupo. Guardado aqui para o app saber disso mesmo sem internet
  fechado: z.boolean().optional(),
});

export const Vistoria = z.object({
  vistoriaId: z.string().uuid(),
  versaoChecklist: z.string().default('1.0'),
  versaoClassificacao: z.string().default('1.0'),
  status: z.enum(['rascunho', 'em_andamento', 'concluida', 'arquivada']).default('rascunho'),
  revisao: z.number().int().nonnegative().default(0),
  dataCriacao: z.string(),
  dataUltimaEdicao: z.string(),
  sincronizada: z.boolean().default(false),
  dataUltimaSincronizacao: z.string().nullable().default(null),
  consentimento: Consentimento.default({ aceito: false, versaoTermo: '1.0', dataAceite: null }),
  blocoAvaliado: z.string().min(1),
  instituicao: FichaInstituicao.optional(),
  triagem: Triagem.default({ nivelEnsino: 'nao_aplicavel', respostas: {} }),
  dadosVistoria: z.record(z.string(), RespostaCriterio).default({}),
  resultadoSnapshot: SnapshotResultado.nullable().default(null),
  grupo: GrupoVistoria.nullable().default(null),
});

export const EnvelopeExportacao = z.object({
  formato: z.literal('vistoria-ufca'),
  versaoFormato: z.number().int().default(1),
  exportadoEm: z.string(),
  versaoApp: z.string().default('0.4.2'),
  vistorias: z.array(Vistoria).min(1),
});
