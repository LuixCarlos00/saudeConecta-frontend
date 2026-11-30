import { Injectable } from '@angular/core';
import { HistoricoCompletoPacienteResponse } from 'src/app/shared/models/historico-completo-paciente-response.interface';

/*
 * "IA local" do histórico do paciente: um resumo montado por REGRAS (palavras-chave, códigos CID,
 * faixas de sinais vitais), sem modelo de linguagem e sem enviar dados para fora do navegador.
 * A tela avisa isso ao profissional (AVISO_RESUMO): é apoio de leitura, não diagnóstico.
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

type Registro = Partial<HistoricoCompletoPacienteResponse> & Record<string, any>;

interface RegistroDatado {
  registro: Registro;
  data: Date | null;
}

const DIA_MS = 86_400_000;
const LIMITE_TIMELINE = 10;

/** Palavra que, pouco antes do termo e na mesma frase, indica que ele foi negado ("nega diabetes"). */
const NEGACAO = /\b(nega|nego|negou|negam|sem|nao|ausencia de|ausente|descarta|descartad[oa]|exclui|excluid[oa])\b[^.;\n]{0,25}$/;

/** Condições crônicas reconhecidas no texto livre (já sem acento). */
const CRONICAS: { nome: string; termos: string[]; urgente?: boolean }[] = [
  { nome: 'Hipertensão', termos: ['hipertensao', 'hipertenso', 'hipertensa', 'has'], urgente: true },
  { nome: 'Diabetes', termos: ['diabetes', 'diabetico', 'diabetica', 'dm2', 'dm1'], urgente: true },
  { nome: 'Insuficiência cardíaca', termos: ['insuficiencia cardiaca'], urgente: true },
  { nome: 'Doença renal crônica', termos: ['doenca renal cronica', 'insuficiencia renal'], urgente: true },
  { nome: 'Asma', termos: ['asma', 'asmatico', 'asmatica'] },
  { nome: 'DPOC', termos: ['dpoc', 'doenca pulmonar obstrutiva'] },
  { nome: 'Dislipidemia', termos: ['dislipidemia', 'colesterol alto', 'hipercolesterolemia', 'triglicerideos altos'] },
  { nome: 'Hipotireoidismo', termos: ['hipotireoidismo'] },
  { nome: 'Hipertireoidismo', termos: ['hipertireoidismo'] },
  { nome: 'Depressão', termos: ['depressao', 'depressivo', 'depressiva'] },
  { nome: 'Ansiedade', termos: ['ansiedade', 'transtorno ansioso'] },
  { nome: 'Enxaqueca', termos: ['enxaqueca', 'migranea'] },
  { nome: 'Osteoporose', termos: ['osteoporose'] },
  { nome: 'Artrite', termos: ['artrite', 'artrose'] },
  { nome: 'Refluxo', termos: ['refluxo', 'drge'] },
  { nome: 'Gastrite', termos: ['gastrite'] },
  { nome: 'Rinite', termos: ['rinite'] },
  { nome: 'Obesidade', termos: ['obesidade'] },
  { nome: 'Fibromialgia', termos: ['fibromialgia'] },
  { nome: 'Epilepsia', termos: ['epilepsia'] },
  { nome: 'Insônia', termos: ['insonia'] },
];

/** Prefixos de CID-10 (sem ponto) que indicam as mesmas condições crônicas. */
const CRONICAS_POR_CID: { prefixos: string[]; nome: string }[] = [
  { prefixos: ['I10', 'I11', 'I12', 'I13', 'I15'], nome: 'Hipertensão' },
  { prefixos: ['E10', 'E11', 'E12', 'E13', 'E14'], nome: 'Diabetes' },
  { prefixos: ['I50'], nome: 'Insuficiência cardíaca' },
  { prefixos: ['N18'], nome: 'Doença renal crônica' },
  { prefixos: ['J45'], nome: 'Asma' },
  { prefixos: ['J44'], nome: 'DPOC' },
  { prefixos: ['E78'], nome: 'Dislipidemia' },
  { prefixos: ['E03'], nome: 'Hipotireoidismo' },
  { prefixos: ['E05'], nome: 'Hipertireoidismo' },
  { prefixos: ['F32', 'F33'], nome: 'Depressão' },
  { prefixos: ['F41'], nome: 'Ansiedade' },
  { prefixos: ['G43'], nome: 'Enxaqueca' },
  { prefixos: ['M80', 'M81'], nome: 'Osteoporose' },
  { prefixos: ['M05', 'M06', 'M15', 'M16', 'M17'], nome: 'Artrite' },
  { prefixos: ['K21'], nome: 'Refluxo' },
  { prefixos: ['K29'], nome: 'Gastrite' },
  { prefixos: ['J30'], nome: 'Rinite' },
  { prefixos: ['E66'], nome: 'Obesidade' },
  { prefixos: ['M797'], nome: 'Fibromialgia' },
  { prefixos: ['G40'], nome: 'Epilepsia' },
  { prefixos: ['G47'], nome: 'Insônia' },
];

/** Sintomas que viram "alerta clínico" quando aparecem sem negação. */
const SINTOMAS_ALERTA = [
  'dor no peito', 'dor toracica', 'falta de ar', 'dispneia', 'dificuldade para respirar', 'desmaio', 'sincope',
  'sangramento', 'hemorragia', 'febre alta', 'vomito persistente', 'confusao mental', 'perda de visao',
  'paralisia', 'dificuldade para falar', 'dor abdominal intensa', 'dor intensa', 'convulsao',
];

/** Medicamentos comuns: reconhecidos mesmo quando a prescrição não segue o padrão "nome + dose". */
const MEDICAMENTOS_CONHECIDOS = [
  'ibuprofeno', 'paracetamol', 'dipirona', 'amoxicilina', 'losartana', 'metformina', 'omeprazol',
  'atorvastatina', 'sinvastatina', 'salbutamol', 'diazepam', 'captopril', 'enalapril', 'hidroclorotiazida',
  'sertralina', 'fluoxetina', 'anlodipino', 'amlodipina', 'azitromicina', 'prednisona', 'insulina',
  'carvedilol', 'espironolactona', 'furosemida', 'metoprolol', 'levotiroxina', 'clonazepam', 'nimesulida',
  'cefalexina', 'ciclobenzaprina', 'loratadina', 'dexametasona', 'clorexidina', 'cetoprofeno',
];

/** "Nome 5 mg", "Nome 500mg", "Nome 0,5 ml"... no começo de cada item da prescrição. */
const PADRAO_MEDICAMENTO =
  /^[\s\-•*\d.)]*([a-zà-ÿ][a-zà-ÿ\- ]{2,40}?)\s+\d+(?:[.,]\d+)?\s*(mg|mcg|µg|g|ml|ui|%|gotas)(?![a-z])/i;

/** Hábitos que entram no resumo odontológico (já sem acento). */
const HABITOS = ['bruxismo', 'tabagismo', 'fumante', 'etilismo', 'onicofagia', 'respiracao bucal', 'succao digital'];

/**
 * Status do odontograma que pedem ação (já sem acento, comparados pelo começo do texto).
 * Obturado, prótese, implante, canal e ausente são situações já tratadas: ficam de fora.
 */
const DENTE_ATENCAO = ['cariad', 'carie', 'tratamento', 'fratur', 'extracao'];

@Injectable({ providedIn: 'root' })
export class IALocalService {

  /**
   * Monta o resumo clínico do histórico do paciente.
   *
   * @param historico registros do histórico (médicos e/ou odontológicos), em qualquer ordem
   * @param tipo prontuário de onde o resumo foi pedido: muda as recomendações e o texto
   * @returns resumo pronto para a tela; com histórico vazio, um resumo zerado
   */
  analisarHistorico(historico: Registro[] | null | undefined, tipo: TipoResumo = 'medico'): ResumoClinico {
    if (!historico?.length) return this.resumoVazio();

    const ordenado = this.ordenarPorData(historico);
    const registros = ordenado.map(r => r.registro);
    const periodo = this.calcularPeriodo(ordenado);
    const condicoes = this.extrairCondicoes(registros);
    const alertas = this.extrairAlertas(registros);
    const vitais = this.ultimosVitais(ordenado);
    const avaliacao = this.avaliarVitais(vitais);
    const evolucao = this.calcularEvolucao(registros);
    const frequencia = this.calcularFrequencia(ordenado);

    const resumo: ResumoClinico = {
      totalConsultas: ordenado.length,
      periodo: periodo && {
        primeira: this.formatarData(periodo.primeira),
        ultima: this.formatarData(periodo.ultima),
        dias: periodo.dias,
        meses: Math.floor(periodo.dias / 30),
      },
      intervaloDias: periodo && periodo.consultasDatadas > 1
        ? Math.round(periodo.dias / (periodo.consultasDatadas - 1)) : null,
      gravidadeGeral: this.calcularGravidade(condicoes, alertas, avaliacao.anormais, evolucao, frequencia.tendencia),
      condicoesCronicas: condicoes,
      diagnosticos: this.extrairDiagnosticos(registros),
      alertasClinicos: alertas,
      medicamentos: this.extrairMedicamentos(registros),
      vitais,
      vitaisAnormais: avaliacao.anormais,
      vitaisDescricoes: avaliacao.descricoes,
      evolucao,
      frequencia,
      timeline: this.montarTimeline(ordenado),
      recomendacoes: [],
      odonto: this.resumirOdonto(registros),
      secoesTexto: [],
      textoResumo: '',
    };
    resumo.recomendacoes = this.gerarRecomendacoes(resumo, tipo);
    resumo.secoesTexto = this.montarSecoes(resumo, ordenado, tipo);
    resumo.textoResumo = resumo.secoesTexto.map(sec => `${sec.titulo}: ${sec.texto}`).join('\n\n');
    return resumo;
  }

  /**
   * IMC (peso / altura²) com a classificação da OMS.
   *
   * @param peso peso em kg ("72,5" ou "72.5")
   * @param altura altura em metros ("1,70") ou centímetros ("170")
   * @returns IMC com uma casa decimal, ou null se faltar dado ou o valor for implausível
   */
  imc(peso: unknown, altura: unknown): { valor: number; classificacao: string } | null {
    const p = this.numero(peso);
    const h = this.alturaEmMetros(altura);
    if (!p || !h || h < 0.5) return null;
    const valor = Math.round((p / (h * h)) * 10) / 10;
    if (valor < 10 || valor > 80) return null;
    const classificacao = valor < 18.5 ? 'abaixo do peso' : valor < 25 ? 'adequado' : valor < 30 ? 'sobrepeso' : 'obesidade';
    return { valor, classificacao };
  }

  // ------------------------------------------------------------------ datas

  /**
   * Data do registro. "aaaa-mm-dd" vira meia-noite no fuso LOCAL: `new Date('2026-11-03')` é
   * meia-noite UTC, que no Brasil aparece como 02/11.
   */
  private dataDoRegistro(r: Registro): Date | null {
    for (const valor of [r.dataFinalizado, r.dataFinalizadoDentista, r.dataHora]) {
      const data = this.parseData(valor);
      if (data) return data;
    }
    return null;
  }

  private parseData(valor: unknown): Date | null {
    if (!valor || typeof valor !== 'string') return null;
    const soData = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
    const data = soData ? new Date(+soData[1], +soData[2] - 1, +soData[3]) : new Date(valor);
    return isNaN(data.getTime()) ? null : data;
  }

  /** Mais antigo primeiro; registros sem data vão para o começo. */
  private ordenarPorData(historico: Registro[]): RegistroDatado[] {
    return historico
      .map(registro => ({ registro, data: this.dataDoRegistro(registro) }))
      .sort((a, b) => (a.data?.getTime() ?? 0) - (b.data?.getTime() ?? 0));
  }

  private calcularPeriodo(ordenado: RegistroDatado[]) {
    const datas = ordenado.map(r => r.data).filter((d): d is Date => !!d);
    if (!datas.length) return null;
    const primeira = datas[0];
    const ultima = datas[datas.length - 1];
    return {
      primeira, ultima,
      dias: Math.round((ultima.getTime() - primeira.getTime()) / DIA_MS),
      consultasDatadas: datas.length,
    };
  }

  // ------------------------------------------------------------------ texto livre

  /** Minúsculas e sem acento, para "Hipertensão" casar com "hipertensao". */
  private normalizar(texto: unknown): string {
    return String(texto ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  private textoClinico(r: Registro): string {
    return this.normalizar([
      r.queixaPrincipal, r.anamnese, r.diagnostico, r.observacao, r.conduta, r.orientacoes, r.cidTexto,
    ].filter(Boolean).join(' . '));
  }

  /**
   * O termo aparece como palavra inteira e sem negação logo antes?
   * ("asma" não casa com "plasma"; "nega diabetes" não conta como diabetes.)
   */
  private mencionaAfirmando(textoNormalizado: string, termo: string): boolean {
    const escapado = termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escapado}(?=[^a-z0-9]|$)`, 'g');
    let achou: RegExpExecArray | null;
    while ((achou = regex.exec(textoNormalizado)) !== null) {
      const antes = textoNormalizado.slice(Math.max(0, achou.index - 40), achou.index + achou[1].length);
      if (!NEGACAO.test(antes)) return true;
    }
    return false;
  }

  private codigosCid(r: Registro): string[] {
    return String(r.cidTexto ?? '').toUpperCase().match(/\b[A-Z]\d{2}(?:\.\d{1,2})?\b/g) ?? [];
  }

  // ------------------------------------------------------------------ extrações

  private extrairCondicoes(registros: Registro[]): CondicaoCronica[] {
    const contagem = new Map<string, number>();
    for (const r of registros) {
      const texto = this.textoClinico(r);
      const noRegistro = new Set<string>();
      for (const c of CRONICAS) {
        if (c.termos.some(t => this.mencionaAfirmando(texto, t))) noRegistro.add(c.nome);
      }
      for (const cid of this.codigosCid(r)) {
        const semPonto = cid.replace('.', '');
        const achado = CRONICAS_POR_CID.find(c => c.prefixos.some(p => semPonto.startsWith(p)));
        if (achado) noRegistro.add(achado.nome);
      }
      noRegistro.forEach(nome => contagem.set(nome, (contagem.get(nome) ?? 0) + 1));
    }
    return [...contagem.entries()]
      .map(([nome, frequencia]) => ({ nome, frequencia, urgente: !!CRONICAS.find(c => c.nome === nome)?.urgente }))
      .sort((a, b) => Number(b.urgente) - Number(a.urgente) || b.frequencia - a.frequencia);
  }

  /** Diagnósticos do campo CID (estruturado); sem CID, usa o texto do diagnóstico. */
  private extrairDiagnosticos(registros: Registro[]): DiagnosticoCid[] {
    const contagem = new Map<string, DiagnosticoCid>();
    for (const r of registros) {
      const itens = String(r.cidTexto ?? '').split(/[;\n]+/).map(s => s.trim()).filter(Boolean);
      const entradas = itens.length
        ? itens.map(item => {
            const m = /^([A-Z]\d{2}(?:\.\d{1,2})?)\s*[-–:]?\s*(.*)$/i.exec(item);
            return m ? { codigo: m[1].toUpperCase(), nome: m[2] || m[1].toUpperCase() } : { codigo: '', nome: item };
          })
        : (r.diagnostico ? [{ codigo: '', nome: String(r.diagnostico).trim().replace(/\.$/, '') }] : []);
      const vistos = new Set<string>();
      for (const e of entradas) {
        const chave = e.codigo || this.normalizar(e.nome);
        if (vistos.has(chave)) continue;
        vistos.add(chave);
        const atual = contagem.get(chave);
        if (atual) atual.frequencia++;
        else contagem.set(chave, { codigo: e.codigo, nome: e.nome, frequencia: 1 });
      }
    }
    return [...contagem.values()].sort((a, b) => b.frequencia - a.frequencia).slice(0, 8);
  }

  private extrairAlertas(registros: Registro[]): string[] {
    const achados = new Set<string>();
    for (const r of registros) {
      const texto = this.textoClinico(r);
      SINTOMAS_ALERTA.forEach(s => { if (this.mencionaAfirmando(texto, s)) achados.add(this.capitalizar(s)); });
    }
    return [...achados];
  }

  /** Medicamentos das prescrições: padrão "nome + dose" e lista de nomes comuns. */
  private extrairMedicamentos(registros: Registro[]): ItemFrequencia[] {
    const contagem = new Map<string, ItemFrequencia>();
    for (const r of registros) {
      const prescricao = String(r.prescricao ?? '');
      if (!prescricao.trim()) continue;
      const noRegistro = new Map<string, string>();
      for (const item of prescricao.split(/[\n;]+/)) {
        const m = PADRAO_MEDICAMENTO.exec(item);
        if (m) noRegistro.set(this.normalizar(m[1].trim()), this.capitalizar(m[1].trim().toLowerCase()));
      }
      const normalizada = this.normalizar(prescricao);
      for (const nome of MEDICAMENTOS_CONHECIDOS) {
        const jaContado = [...noRegistro.keys()].some(k => k.includes(nome));
        if (!jaContado && this.mencionaAfirmando(normalizada, nome)) noRegistro.set(nome, this.capitalizar(nome));
      }
      noRegistro.forEach((nome, chave) => {
        const atual = contagem.get(chave);
        if (atual) atual.frequencia++;
        else contagem.set(chave, { nome, frequencia: 1 });
      });
    }
    return [...contagem.values()].sort((a, b) => b.frequencia - a.frequencia);
  }

  // ------------------------------------------------------------------ sinais vitais

  private numero(valor: unknown): number | null {
    const n = parseFloat(String(valor ?? '').replace(',', '.').replace(/[^\d.]/g, ''));
    return isNaN(n) ? null : n;
  }

  private pressao(valor: unknown): { s: number; d: number } | null {
    const m = /(\d{2,3})\s*[x/]\s*(\d{2,3})/i.exec(String(valor ?? ''));
    return m ? { s: +m[1], d: +m[2] } : null;
  }

  /** Altura em metros, aceitando "1.70", "1,70 m" ou "170". */
  private alturaEmMetros(valor: unknown): number | null {
    const a = this.numero(valor);
    if (!a) return null;
    return a > 3 ? a / 100 : a;
  }

  private ultimosVitais(ordenado: RegistroDatado[]): UltimosVitais | null {
    const recentes = [...ordenado].reverse();
    const ultimo = (campo: string) =>
      String(recentes.find(r => String(r.registro[campo] ?? '').trim())?.registro[campo] ?? '').trim();
    const vitais = {
      pressao: ultimo('pressao'), pulso: ultimo('pulso'), temperatura: ultimo('temperatura'),
      saturacao: ultimo('saturacao'), peso: ultimo('peso'), altura: ultimo('altura'),
    };
    if (!Object.values(vitais).some(Boolean)) return null;
    const comVital = recentes.find(r => ['pressao', 'pulso', 'temperatura', 'saturacao', 'peso'].some(c => r.registro[c]));
    return { ...vitais, imc: this.imc(vitais.peso, vitais.altura), data: this.formatarData(comVital?.data ?? null) };
  }

  private avaliarVitais(v: UltimosVitais | null): { anormais: string[]; descricoes: string[] } {
    const anormais: string[] = [];
    const descricoes: string[] = [];
    if (!v) return { anormais, descricoes };

    const pa = this.pressao(v.pressao);
    if (pa && (pa.s >= 140 || pa.d >= 90)) { anormais.push('pressao'); descricoes.push(`PA elevada: ${pa.s}x${pa.d} mmHg`); }
    else if (pa && (pa.s < 90 || pa.d < 60)) { anormais.push('pressao'); descricoes.push(`PA baixa: ${pa.s}x${pa.d} mmHg`); }

    const temp = this.numero(v.temperatura);
    if (temp && temp >= 37.8) { anormais.push('temperatura'); descricoes.push(`Febre: ${temp}°C`); }

    const sat = this.numero(v.saturacao);
    if (sat && sat < 95) { anormais.push('saturacao'); descricoes.push(`SpO₂ baixa: ${sat}%`); }

    const pulso = this.numero(v.pulso);
    if (pulso && pulso > 100) { anormais.push('pulso'); descricoes.push(`Taquicardia: ${pulso} bpm`); }
    else if (pulso && pulso < 50) { anormais.push('pulso'); descricoes.push(`Bradicardia: ${pulso} bpm`); }

    if (v.imc && v.imc.valor >= 30) { anormais.push('imc'); descricoes.push(`Obesidade: IMC ${v.imc.valor}`); }
    else if (v.imc && v.imc.valor >= 25) descricoes.push(`Sobrepeso: IMC ${v.imc.valor}`);
    else if (v.imc && v.imc.valor < 18.5) { anormais.push('imc'); descricoes.push(`Baixo peso: IMC ${v.imc.valor}`); }

    return { anormais, descricoes };
  }

  private calcularEvolucao(registros: Registro[]): EvolucaoVitais {
    const pressoes = registros.map(r => this.pressao(r.pressao)).filter((p): p is { s: number; d: number } => !!p);
    const pesos = registros.map(r => this.numero(r.peso)).filter((p): p is number => !!p);
    return {
      pressaoElevada: { elevadas: pressoes.filter(p => p.s >= 140 || p.d >= 90).length, total: pressoes.length },
      peso: pesos.length > 1 ? {
        inicial: pesos[0],
        final: pesos[pesos.length - 1],
        variacaoPercentual: Math.round(((pesos[pesos.length - 1] - pesos[0]) / pesos[0]) * 1000) / 10,
      } : null,
    };
  }

  private calcularFrequencia(ordenado: RegistroDatado[]): ResumoClinico['frequencia'] {
    const agora = Date.now();
    const idadeEmDias = (d: Date | null) => (d ? (agora - d.getTime()) / DIA_MS : Infinity);
    const recente = ordenado.filter(r => idadeEmDias(r.data) <= 180).length;
    const anterior = ordenado.filter(r => idadeEmDias(r.data) > 180 && idadeEmDias(r.data) <= 360).length;

    if (recente > anterior + 1) {
      return { recente, anterior, tendencia: 'crescente', descricao: 'Aumento recente de consultas, o que pode indicar quadro agudo ou descompensação' };
    }
    if (anterior > recente + 1) {
      return { recente, anterior, tendencia: 'decrescente', descricao: 'Redução recente de consultas, o que sugere paciente estabilizado' };
    }
    return { recente, anterior, tendencia: 'estavel', descricao: 'Frequência estável de consultas' };
  }

  // ------------------------------------------------------------------ odontologia

  private resumirOdonto(registros: Registro[]): ResumoOdonto | null {
    const odonto = registros.filter(r => String(r.tipoProntuario).toUpperCase() === 'DENTISTA');
    if (!odonto.length) return null;
    const recentes = [...odonto].reverse();

    const procedimentos = new Map<string, ItemFrequencia>();
    for (const r of odonto) {
      const itens = String(r.tussTexto ?? '').split(/[;\n]+/)
        .map(s => s.replace(/^\s*\d{6,10}\s*[-–:]\s*/, '').trim()).filter(Boolean);
      new Set(itens).forEach(nome => {
        const chave = this.normalizar(nome);
        const atual = procedimentos.get(chave);
        if (atual) atual.frequencia++;
        else procedimentos.set(chave, { nome, frequencia: 1 });
      });
    }

    const comOdontograma = recentes.find(r => r.dentes?.length);
    const dentesAtencao = (comOdontograma?.dentes ?? [])
      .filter(d => DENTE_ATENCAO.some(a => this.normalizar(d.status).trim().startsWith(a)))
      .map(d => ({ numeroFdi: d.numeroFdi, status: d.status, observacao: d.observacao ?? '' }))
      .sort((a, b) => a.numeroFdi - b.numeroFdi);

    const ultimo = (campo: string) => String(recentes.find(r => String(r[campo] ?? '').trim())?.[campo] ?? '').trim();
    const habitos = new Set<string>();
    for (const r of odonto) {
      const texto = this.normalizar(r.habitosNocivos);
      HABITOS.forEach(h => { if (this.mencionaAfirmando(texto, h)) habitos.add(this.capitalizar(h)); });
    }

    return {
      consultas: odonto.length,
      procedimentos: [...procedimentos.values()].sort((a, b) => b.frequencia - a.frequencia),
      dentesAtencao,
      higieneBucal: ultimo('higieneBucal'),
      condicaoGengival: ultimo('condicaoGengival'),
      habitosNocivos: [...habitos],
    };
  }

  // ------------------------------------------------------------------ síntese

  private montarTimeline(ordenado: RegistroDatado[]): TimelineItem[] {
    return [...ordenado].reverse().slice(0, LIMITE_TIMELINE).map(({ registro: r, data }) => {
      const tags: string[] = [];
      const texto = this.textoClinico(r);
      if (this.mencionaAfirmando(texto, 'hipertensao')) tags.push('Hipertensão');
      if (this.mencionaAfirmando(texto, 'diabetes')) tags.push('Diabetes');
      if (this.mencionaAfirmando(texto, 'febre')) tags.push('Febre');
      if (r.prescricao) tags.push('Prescrição');
      if (r.solicitacaoExameTexto || r.exame) tags.push('Exames');
      if (r.procedimentos) tags.push('Procedimento');
      const partes = [r.queixaPrincipal, r.diagnostico].filter(Boolean).map(s => String(s).trim());
      return {
        data: this.formatarData(data),
        tipo: String(r.tipoProntuario ?? ''),
        profissional: String(r.profissionalNome ?? ''),
        resumo: partes.join(' — ') || 'Sem detalhes registrados',
        tags,
      };
    });
  }

  private calcularGravidade(
    condicoes: CondicaoCronica[], alertas: string[], vitaisAnormais: string[],
    evolucao: EvolucaoVitais, tendencia: string,
  ): ResumoClinico['gravidadeGeral'] {
    let pontos = 0;
    pontos += condicoes.filter(c => c.urgente).length * 2 + condicoes.filter(c => !c.urgente).length;
    pontos += Math.min(alertas.length, 3) * 2;
    pontos += vitaisAnormais.length;
    const { elevadas, total } = evolucao.pressaoElevada;
    if (total >= 3 && elevadas / total >= 0.5) pontos += 1;
    if (tendencia === 'crescente') pontos += 1;
    if (pontos >= 6) return 'alta';
    if (pontos >= 2) return 'moderada';
    return 'baixa';
  }

  private gerarRecomendacoes(r: ResumoClinico, tipo: TipoResumo): Recomendacao[] {
    const recs: Recomendacao[] = [];
    const add = (prioridade: Recomendacao['prioridade'], titulo: string, descricao: string) =>
      recs.push({ titulo, descricao, prioridade });
    const { elevadas, total } = r.evolucao.pressaoElevada;
    const descricaoVital = (prefixo: RegExp) => r.vitaisDescricoes.find(d => prefixo.test(d)) ?? '';

    if (r.alertasClinicos.length) {
      add('alta', 'Sintomas de alerta no histórico', `${r.alertasClinicos.slice(0, 3).join(', ')}: confirmar se o quadro foi resolvido.`);
    }
    if (r.vitaisAnormais.includes('saturacao')) add('alta', 'Saturação baixa', `${descricaoVital(/^SpO/)} na última aferição: reavaliar.`);
    if (r.vitaisAnormais.includes('pressao')) {
      add('alta', 'Pressão fora da faixa', `${descricaoVital(/^PA/)} na última aferição: conferir antes de procedimentos.`);
    } else if (total >= 3 && elevadas / total >= 0.5) {
      add('media', 'Pressão elevada recorrente', `PA ≥ 140/90 em ${elevadas} de ${total} aferições.`);
    }
    if (r.vitaisAnormais.includes('temperatura')) add('alta', 'Febre registrada', `${descricaoVital(/^Febre/)} na última aferição.`);
    if (r.vitaisAnormais.includes('pulso')) add('media', 'Frequência cardíaca alterada', `${descricaoVital(/cardia/)} na última aferição.`);

    if (r.condicoesCronicas.length >= 3) {
      add('media', 'Várias condições crônicas',
        `${r.condicoesCronicas.length} condições identificadas: considerar revisão de medicamentos e abordagem multiprofissional.`);
    }
    if (r.medicamentos.length >= 5) {
      add('media', 'Muitos medicamentos', `${r.medicamentos.length} medicamentos diferentes nas prescrições: avaliar interações.`);
    }
    if (r.evolucao.peso && Math.abs(r.evolucao.peso.variacaoPercentual) >= 5) {
      const { inicial, final, variacaoPercentual } = r.evolucao.peso;
      add('media', 'Variação de peso',
        `${variacaoPercentual > 0 ? 'Ganho' : 'Perda'} de ${Math.abs(variacaoPercentual)}% (${inicial} → ${final} kg) no período.`);
    }
    if (r.frequencia.tendencia === 'crescente') add('media', 'Aumento de consultas', `${r.frequencia.descricao}.`);

    if (r.odonto && tipo === 'dentista') {
      const o = r.odonto;
      if (o.dentesAtencao.length) {
        add('media', 'Dentes que pedem atenção',
          `${o.dentesAtencao.map(d => `${d.numeroFdi} (${d.status})`).join(', ')} no último odontograma.`);
      }
      if (/deficiente|ruim|precaria/.test(this.normalizar(o.higieneBucal))) {
        add('media', 'Higiene bucal deficiente', 'Reforçar a orientação de escovação e fio dental.');
      }
      if (r.condicoesCronicas.some(c => c.nome === 'Diabetes')) {
        add('media', 'Diabetes e saúde periodontal', 'Paciente diabético: acompanhar a condição gengival.');
      }
      if (o.habitosNocivos.length) add('baixa', 'Hábitos nocivos', `${o.habitosNocivos.join(', ')}: considerar no plano de tratamento.`);
    }

    if (!recs.length) add('baixa', 'Nenhum alerta identificado', 'Manter o acompanhamento regular.');
    const ordem = { alta: 0, media: 1, baixa: 2 };
    return recs.sort((a, b) => ordem[a.prioridade] - ordem[b.prioridade]);
  }

  /**
   * Texto do resumo em seções. Cada seção diz o que foi encontrado e o que isso significa; quando não
   * há dado, diz o que faltou (para o profissional saber que o resumo olhou e não achou, e não que esqueceu).
   */
  private montarSecoes(r: ResumoClinico, ordenado: RegistroDatado[], tipo: TipoResumo): SecaoTexto[] {
    const registros = ordenado.map(o => o.registro);
    const ultimo = ordenado[ordenado.length - 1];
    const secoes: SecaoTexto[] = [
      { titulo: 'Panorama', texto: this.textoPanorama(r, registros) },
      { titulo: 'Quadro clínico', texto: this.textoQuadroClinico(r) },
      { titulo: 'Tratamento', texto: this.textoTratamento(r, ultimo.registro) },
      { titulo: 'Sinais vitais', texto: this.textoSinaisVitais(r) },
    ];
    if (r.odonto && (tipo === 'dentista' || r.odonto.consultas === r.totalConsultas)) {
      secoes.push({ titulo: 'Saúde bucal', texto: this.textoOdonto(r.odonto) });
    }
    secoes.push({ titulo: 'Última consulta', texto: this.textoUltimaConsulta(ultimo) });
    secoes.push({ titulo: 'Pontos de atenção', texto: this.textoPontosDeAtencao(r) });
    return secoes;
  }

  private textoPanorama(r: ResumoClinico, registros: Registro[]): string {
    const n = r.totalConsultas;
    const medicas = registros.filter(x => String(x.tipoProntuario).toUpperCase() === 'MEDICO').length;
    const odonto = registros.filter(x => String(x.tipoProntuario).toUpperCase() === 'DENTISTA').length;
    const tipos = medicas && odonto
      ? ` (${medicas} médica${medicas > 1 ? 's' : ''} e ${odonto} odontológica${odonto > 1 ? 's' : ''})` : '';
    const frases: string[] = [];
    if (r.periodo && r.periodo.dias > 0) {
      const duracao = r.periodo.meses ? `cerca de ${r.periodo.meses} ${r.periodo.meses > 1 ? 'meses' : 'mês'}` : `${r.periodo.dias} dias`;
      frases.push(`O paciente tem ${n} consultas registradas${tipos}, de ${r.periodo.primeira} a ${r.periodo.ultima}, `
        + `o que dá ${duracao} de acompanhamento${r.intervaloDias ? ` e um intervalo médio de ${r.intervaloDias} dias entre uma consulta e outra` : ''}.`);
    } else {
      frases.push(`O paciente tem ${n} consulta${n > 1 ? 's' : ''} registrada${n > 1 ? 's' : ''}${tipos}`
        + `${r.periodo ? ` em ${r.periodo.ultima}` : ''}, então ainda não há histórico suficiente para avaliar a evolução ao longo do tempo.`);
    }
    frases.push(`Nos últimos 6 meses foram ${r.frequencia.recente} consulta${r.frequencia.recente === 1 ? '' : 's'}, `
      + `contra ${r.frequencia.anterior} nos 6 meses anteriores (${this.minusculaInicial(r.frequencia.descricao)}).`);
    const profissionais = [...new Set(registros.map(x => String(x.profissionalNome ?? '').trim()).filter(Boolean))];
    if (profissionais.length) {
      frases.push(profissionais.length === 1
        ? `Todas as consultas foram feitas com ${profissionais[0]}${this.especialidade(registros, profissionais[0])}.`
        : `O paciente passou por ${profissionais.length} profissionais: ${this.listar(profissionais.slice(0, 4))}`
          + `${profissionais.length > 4 ? ' e outros' : ''}.`);
    }
    return frases.join(' ');
  }

  private textoQuadroClinico(r: ResumoClinico): string {
    const n = r.totalConsultas;
    const frases: string[] = [];
    if (r.diagnosticos.length) {
      const principal = r.diagnosticos[0];
      const nomePrincipal = `${principal.codigo ? principal.codigo + ' ' : ''}${principal.nome}`;
      frases.push(`O diagnóstico mais frequente é ${nomePrincipal}, registrado em ${principal.frequencia} de ${n} consulta${n > 1 ? 's' : ''}`
        + (n > 1 && principal.frequencia / n >= 0.5
          ? ', o que indica um quadro recorrente que vem sendo acompanhado.'
          : '.'));
      const outros = r.diagnosticos.slice(1, 4)
        .map(d => `${d.codigo ? d.codigo + ' ' : ''}${d.nome}${d.frequencia > 1 ? ` (${d.frequencia}x)` : ''}`);
      if (outros.length) frases.push(`Também aparecem: ${this.listar(outros)}.`);
    } else {
      frases.push('Nenhum diagnóstico ou código CID foi preenchido nas consultas, por isso o resumo não consegue apontar o motivo principal do acompanhamento.');
    }
    if (r.condicoesCronicas.length) {
      const urgentes = r.condicoesCronicas.filter(c => c.urgente).map(c => c.nome);
      frases.push(`Condições crônicas citadas no histórico: ${this.listar(r.condicoesCronicas.map(c => `${c.nome}${c.frequencia > 1 ? ` (${c.frequencia}x)` : ''}`))}.`
        + (urgentes.length ? ` ${this.listar(urgentes)} ${urgentes.length > 1 ? 'pedem' : 'pede'} acompanhamento próximo e cuidado com procedimentos e medicamentos.` : ''));
    } else {
      frases.push('Nenhuma condição crônica (como hipertensão, diabetes ou asma) foi citada nos textos dos prontuários nem identificada pelos códigos CID.');
    }
    frases.push(r.alertasClinicos.length
      ? `Há registro de sintomas de alerta: ${this.listar(r.alertasClinicos)}. Vale confirmar com o paciente se o quadro foi resolvido.`
      : 'Não há registro de sintomas de alerta, como dor no peito, falta de ar ou sangramento (menções negadas, como "nega dor no peito", não contam).');
    return frases.join(' ');
  }

  private textoTratamento(r: ResumoClinico, ultimo: Registro): string {
    const frases: string[] = [];
    if (r.medicamentos.length) {
      const [principal, ...outros] = r.medicamentos;
      frases.push(`O medicamento mais prescrito é ${principal.nome}, presente em ${principal.frequencia} prescriç${principal.frequencia > 1 ? 'ões' : 'ão'}.`);
      if (outros.length) {
        frases.push(`Também foram prescritos: ${this.listar(outros.slice(0, 5).map(m => `${m.nome}${m.frequencia > 1 ? ` (${m.frequencia}x)` : ''}`))}`
          + `${outros.length > 5 ? ` e mais ${outros.length - 5}` : ''}.`);
      }
      if (r.medicamentos.length >= 5) frases.push('São muitos medicamentos diferentes: vale revisar possíveis interações.');
    } else {
      frases.push('Nenhum medicamento foi identificado nas prescrições do histórico. O resumo reconhece itens no formato "nome + dose" (como "Losartana 50 mg") e os nomes de medicamentos mais comuns.');
    }
    const orientacoes = this.semPontoFinal(ultimo.orientacoes);
    if (orientacoes) frases.push(`Orientações da última consulta: "${orientacoes}".`);
    const exames = this.semPontoFinal(ultimo.solicitacaoExameTexto || ultimo.exame);
    if (exames) frases.push(`Exames pedidos na última consulta: "${exames}". Confira se os resultados já chegaram.`);
    return frases.join(' ');
  }

  private textoSinaisVitais(r: ResumoClinico): string {
    const v = r.vitais;
    if (!v) {
      return 'Não há sinais vitais registrados no histórico. Vale aferir pressão, pulso, temperatura e saturação nesta consulta '
        + 'para criar uma linha de base do paciente e permitir comparar a evolução nas próximas.';
    }
    const frases: string[] = [];
    const medidas = [
      v.pressao && `pressão ${v.pressao} mmHg`, v.pulso && `pulso ${v.pulso} bpm`, v.temperatura && `temperatura ${v.temperatura} °C`,
      v.saturacao && `saturação ${v.saturacao}%`, v.peso && `peso ${v.peso} kg`, v.altura && `altura ${v.altura} m`,
    ].filter((m): m is string => !!m);
    frases.push(`Na aferição mais recente (${v.data}): ${this.listar(medidas)}.`);
    if (v.imc) frases.push(`Com esses dados, o IMC estimado é ${v.imc.valor}, na faixa de ${v.imc.classificacao}.`);
    frases.push(r.vitaisDescricoes.length
      ? `Fora da faixa esperada: ${this.listar(r.vitaisDescricoes.map(d => this.minusculaInicial(d.replace(/^([^:]+): (.+)$/, '$1 ($2)'))))}.`
      : 'Todos os valores da última aferição estão dentro das faixas usadas pelo resumo.');
    const { elevadas, total } = r.evolucao.pressaoElevada;
    if (total > 1) {
      frases.push(elevadas
        ? `Ao longo do histórico, a pressão ficou em 140/90 ou mais em ${elevadas} de ${total} aferições${elevadas / total >= 0.5 ? ', um padrão que merece atenção' : ''}.`
        : `Nas ${total} aferições do histórico a pressão nunca chegou a 140/90.`);
    }
    if (r.evolucao.peso) {
      const { inicial, final, variacaoPercentual } = r.evolucao.peso;
      frases.push(variacaoPercentual === 0
        ? `O peso se manteve em ${final} kg.`
        : `O peso foi de ${inicial} kg para ${final} kg (${variacaoPercentual > 0 ? '+' : ''}${variacaoPercentual}%)`
          + `${Math.abs(variacaoPercentual) >= 5 ? ', uma variação relevante para o período' : ''}.`);
    }
    return frases.join(' ');
  }

  private textoOdonto(o: ResumoOdonto): string {
    const frases: string[] = [`Foram ${o.consultas} consulta${o.consultas > 1 ? 's' : ''} odontológica${o.consultas > 1 ? 's' : ''}.`];
    if (o.procedimentos.length) {
      frases.push(`Procedimentos registrados: ${this.listar(o.procedimentos.slice(0, 4).map(p => `${p.nome}${p.frequencia > 1 ? ` (${p.frequencia}x)` : ''}`))}.`);
    }
    frases.push(o.dentesAtencao.length
      ? `No odontograma mais recente, ${this.listar(o.dentesAtencao.map(d => `o dente ${d.numeroFdi} está ${d.status.toLowerCase()}`))}, o que ainda pede tratamento.`
      : 'O odontograma mais recente não tem dentes com cárie ou tratamento em aberto.');
    const bucal = [
      o.higieneBucal && `a higiene bucal foi considerada ${o.higieneBucal.toLowerCase()}`,
      o.condicaoGengival && `a condição gengival, ${o.condicaoGengival.toLowerCase()}`,
    ].filter((b): b is string => !!b);
    if (bucal.length) frases.push(`Na última avaliação, ${bucal.join(' e ')}.`);
    if (o.habitosNocivos.length) frases.push(`Hábitos nocivos relatados: ${this.listar(o.habitosNocivos)}; eles devem ser considerados no plano de tratamento.`);
    return frases.join(' ');
  }

  private textoUltimaConsulta(ultimo: RegistroDatado): string {
    const r = ultimo.registro;
    const quem = String(r.profissionalNome ?? '').trim();
    const cabecalho = `Em ${this.formatarData(ultimo.data)}${quem ? `, com ${quem}` : ''}`;
    const partes = [
      this.semPontoFinal(r.queixaPrincipal) && `a queixa principal foi "${this.semPontoFinal(r.queixaPrincipal)}"`,
      this.semPontoFinal(r.diagnostico) && `o diagnóstico registrado foi "${this.semPontoFinal(r.diagnostico)}"`,
      this.semPontoFinal(r.conduta || r.planoTratamento) && `a conduta foi "${this.semPontoFinal(r.conduta || r.planoTratamento)}"`,
    ].filter((p): p is string => !!p);
    return partes.length
      ? `${cabecalho}, ${this.listar(partes)}.`
      : `${cabecalho}, a consulta foi registrada sem queixa, diagnóstico ou conduta preenchidos.`;
  }

  private textoPontosDeAtencao(r: ResumoClinico): string {
    const nivel = { baixa: 'baixo', moderada: 'moderado', alta: 'alto' }[r.gravidadeGeral];
    const { elevadas, total } = r.evolucao.pressaoElevada;
    const pesos = [
      r.condicoesCronicas.length && `${r.condicoesCronicas.length} condiç${r.condicoesCronicas.length > 1 ? 'ões crônicas' : 'ão crônica'}`,
      r.alertasClinicos.length && `sintomas de alerta no histórico`,
      r.vitaisAnormais.length && `sinais vitais fora da faixa na última aferição`,
      total >= 3 && elevadas / total >= 0.5 && 'pressão elevada recorrente',
      r.frequencia.tendencia === 'crescente' && 'aumento recente de consultas',
    ].filter((m): m is string => !!m);
    const motivo = pesos.length
      ? `por causa de: ${this.listar(pesos)}`
      : 'porque não apareceram condições crônicas, sintomas de alerta nem sinais vitais fora da faixa';
    const pontos = r.recomendacoes.map((rec, i) => `(${i + 1}) ${rec.titulo} — ${this.semPontoFinal(rec.descricao)}`);
    return `O nível geral de atenção é ${nivel}, ${motivo}. ${pontos.join('; ')}.`;
  }

  /** "Ortopedia" do profissional, quando o histórico traz a especialidade. */
  private especialidade(registros: Registro[], profissional: string): string {
    const esp = registros.find(x => x.profissionalNome === profissional && x.profissionalEspecialidade)?.profissionalEspecialidade;
    return esp ? ` (${esp})` : '';
  }

  /** "a", "a e b", "a, b e c". */
  private listar(itens: string[]): string {
    if (itens.length <= 1) return itens[0] ?? '';
    return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
  }

  private semPontoFinal(texto: unknown): string {
    return String(texto ?? '').trim().replace(/[.;]+$/, '');
  }

  private minusculaInicial(texto: string): string {
    return texto && !/^[A-Z][a-z]?[A-Z0-9]/.test(texto) ? texto.charAt(0).toLowerCase() + texto.slice(1) : texto;
  }

  // ------------------------------------------------------------------ utilitários

  private formatarData(data: Date | null): string {
    return data && !isNaN(data.getTime()) ? data.toLocaleDateString('pt-BR') : '—';
  }

  private capitalizar(texto: string): string {
    return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto;
  }

  private resumoVazio(): ResumoClinico {
    return {
      totalConsultas: 0, periodo: null, intervaloDias: null, gravidadeGeral: 'baixa',
      condicoesCronicas: [], diagnosticos: [], alertasClinicos: [], medicamentos: [],
      vitais: null, vitaisAnormais: [], vitaisDescricoes: [],
      evolucao: { pressaoElevada: { elevadas: 0, total: 0 }, peso: null },
      frequencia: { recente: 0, anterior: 0, tendencia: 'estavel', descricao: 'Sem dados' },
      timeline: [], recomendacoes: [], odonto: null,
      secoesTexto: [], textoResumo: 'Nenhuma consulta registrada.',
    };
  }
}
