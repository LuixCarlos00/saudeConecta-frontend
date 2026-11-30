/*
 * Tipos do resumo do histórico ("Resumir com IA"). Ficam fora de data-access porque o componente de
 * apresentação (components/resumo-clinico) também usa, e components/ não importa data-access.
 */

/** Item contado pelo número de consultas em que aparece. */
export interface ItemFrequencia {
  nome: string;
  frequencia: number;
}

export interface CondicaoCronica extends ItemFrequencia {
  /** Condição que pede acompanhamento próximo (hipertensão, diabetes...). */
  urgente: boolean;
}

export interface DiagnosticoCid extends ItemFrequencia {
  /** Código CID-10 (ex.: M54.5), ou vazio quando o registro não traz código. */
  codigo: string;
}

export interface Recomendacao {
  titulo: string;
  descricao: string;
  prioridade: 'alta' | 'media' | 'baixa';
}

export interface TimelineItem {
  data: string;
  tipo: string;
  profissional: string;
  resumo: string;
  tags: string[];
}

/** Última aferição de cada sinal vital, mesmo que venham de consultas diferentes. */
export interface UltimosVitais {
  pressao: string;
  pulso: string;
  temperatura: string;
  saturacao: string;
  peso: string;
  altura: string;
  imc: { valor: number; classificacao: string } | null;
  /** Data da consulta mais recente com algum sinal vital. */
  data: string;
}

export interface EvolucaoVitais {
  /** Aferições de pressão >= 140/90 sobre o total de aferições. */
  pressaoElevada: { elevadas: number; total: number };
  /** Peso da primeira e da última aferição (kg) e a diferença percentual. */
  peso: { inicial: number; final: number; variacaoPercentual: number } | null;
}

export interface DenteAtencao {
  numeroFdi: number;
  status: string;
  observacao: string;
}

export interface ResumoOdonto {
  consultas: number;
  procedimentos: ItemFrequencia[];
  /** Dentes que pedem ação (cárie, tratamento em aberto...) no odontograma mais recente. */
  dentesAtencao: DenteAtencao[];
  higieneBucal: string;
  condicaoGengival: string;
  habitosNocivos: string[];
}

export interface ResumoClinico {
  totalConsultas: number;
  periodo: { primeira: string; ultima: string; dias: number; meses: number } | null;
  intervaloDias: number | null;
  gravidadeGeral: 'baixa' | 'moderada' | 'alta';
  condicoesCronicas: CondicaoCronica[];
  diagnosticos: DiagnosticoCid[];
  alertasClinicos: string[];
  medicamentos: ItemFrequencia[];
  vitais: UltimosVitais | null;
  vitaisAnormais: string[];
  vitaisDescricoes: string[];
  evolucao: EvolucaoVitais;
  frequencia: {
    recente: number;
    anterior: number;
    tendencia: 'crescente' | 'decrescente' | 'estavel';
    descricao: string;
  };
  timeline: TimelineItem[];
  recomendacoes: Recomendacao[];
  odonto: ResumoOdonto | null;
  /** O resumo em seções ("Panorama", "Quadro clínico"...), na ordem de leitura do prontuário. */
  secoesTexto: SecaoTexto[];
  /** As seções em texto corrido (título: texto, uma por parágrafo), pronto para copiar. */
  textoResumo: string;
}

export interface SecaoTexto {
  titulo: string;
  texto: string;
}

export type TipoResumo = 'medico' | 'dentista';

/** Aviso exibido junto do resumo e incluído no texto copiado. */
export const AVISO_RESUMO =
  'Resumo gerado automaticamente a partir dos registros do histórico. Confira as informações no prontuário: '
  + 'ele não substitui a avaliação clínica.';
