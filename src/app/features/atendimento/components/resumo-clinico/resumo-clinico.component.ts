import { Component, Input, OnDestroy } from '@angular/core';
import {
  AVISO_RESUMO,
  IALocalService,
  ResumoClinico,
  TipoResumo,
} from 'src/app/features/atendimento/data-access/ia-local.service';
import { HistoricoCompletoPacienteResponse } from 'src/app/shared/models/historico-completo-paciente-response.interface';

export type AbaResumo = 'visao' | 'vitais' | 'odonto' | 'timeline' | 'recomendacoes';

/** Tempo da animação "Analisando...": o cálculo é instantâneo, a pausa só dá a sensação de processamento. */
export const ATRASO_ANALISE_MS = 600;

/**
 * Painel "Resumir com IA" do histórico do paciente, usado nas abas de histórico do médico e do dentista.
 * O botão que abre o painel fica no cabeçalho da aba e chama {@link alternar} pela referência do template.
 */
@Component({
  selector: 'app-resumo-clinico',
  templateUrl: './resumo-clinico.component.html',
  styleUrl: './resumo-clinico.component.scss',
})
export class ResumoClinicoComponent implements OnDestroy {

  /** Registros do histórico já carregados pela aba. */
  @Input() historico: HistoricoCompletoPacienteResponse[] = [];

  /** Prontuário de onde o resumo foi pedido. */
  @Input() tipo: TipoResumo = 'medico';

  readonly aviso = AVISO_RESUMO;

  resumo: ResumoClinico | null = null;
  gerando = false;
  exibindo = false;
  abaAtiva: AbaResumo = 'visao';
  copia: 'ok' | 'erro' | null = null;

  private timerAnalise?: ReturnType<typeof setTimeout>;
  private timerCopia?: ReturnType<typeof setTimeout>;

  constructor(private readonly iaLocal: IALocalService) {}

  /**
   * Descarta o resumo e fecha o painel. A aba chama ao recarregar o histórico (ex.: prontuário editado),
   * fora da detecção de mudanças: reagir à troca do @Input mudaria o botão do cabeçalho, que é
   * renderizado antes deste componente, no meio do ciclo (NG0100).
   */
  descartar(): void {
    clearTimeout(this.timerAnalise);
    this.resumo = null;
    this.gerando = false;
    this.exibindo = false;
  }

  ngOnDestroy(): void {
    clearTimeout(this.timerAnalise);
    clearTimeout(this.timerCopia);
  }

  /** Há registros para resumir? O botão do cabeçalho só aparece nesse caso. */
  get disponivel(): boolean {
    return !!this.historico?.length;
  }

  /** Rótulo do botão do cabeçalho conforme o estado do painel. */
  get rotuloBotao(): string {
    if (this.gerando) return 'Analisando...';
    return this.exibindo ? 'Ocultar resumo' : 'Resumir com IA';
  }

  /** Abre o painel (gerando o resumo na primeira vez) ou fecha. */
  alternar(): void {
    if (this.exibindo) {
      this.exibindo = false;
      return;
    }
    if (this.resumo) {
      this.exibindo = true;
      return;
    }
    this.gerar();
  }

  /** Descarta o resumo atual e gera de novo. */
  regerar(): void {
    this.resumo = null;
    this.gerar();
  }

  /**
   * Troca a aba do painel.
   *
   * @param aba aba escolhida
   */
  setAba(aba: AbaResumo): void {
    this.abaAtiva = aba;
  }

  /** Copia o texto do resumo (com o aviso) para colar na anamnese ou num encaminhamento. */
  copiarTexto(): void {
    if (!this.resumo) return;
    const texto = `${this.resumo.textoResumo}\n\n${this.aviso}`;
    const area = navigator.clipboard;
    const resultado = area ? area.writeText(texto) : Promise.reject(new Error('Área de transferência indisponível'));
    resultado
      .then(() => this.marcarCopia('ok'))
      .catch(() => this.marcarCopia('erro'));
  }

  /**
   * Largura da barra de frequência, em % do total de consultas.
   *
   * @param valor consultas do período
   * @param total total de consultas
   * @returns largura CSS, de 0% a 100%
   */
  larguraBarra(valor: number, total: number): string {
    return Math.min(100, Math.round((valor / Math.max(total, 1)) * 100)) + '%';
  }

  private gerar(): void {
    if (!this.disponivel || this.gerando) return;
    this.gerando = true;
    this.exibindo = true;
    this.abaAtiva = 'visao';
    this.timerAnalise = setTimeout(() => {
      try {
        this.resumo = this.iaLocal.analisarHistorico(this.historico, this.tipo);
      } catch (erro) {
        console.error('Falha ao gerar o resumo do histórico:', erro);
        this.resumo = null;
      }
      this.gerando = false;
    }, ATRASO_ANALISE_MS);
  }

  private marcarCopia(resultado: 'ok' | 'erro'): void {
    this.copia = resultado;
    clearTimeout(this.timerCopia);
    this.timerCopia = setTimeout(() => (this.copia = null), 2500);
  }
}
