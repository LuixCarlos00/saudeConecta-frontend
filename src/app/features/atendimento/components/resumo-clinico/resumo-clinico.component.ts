import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { AVISO_RESUMO, ResumoClinico } from 'src/app/features/atendimento/models/resumo-clinico';
import { HistoricoCompletoPacienteResponse } from 'src/app/shared/models/historico-completo-paciente-response.interface';

export type AbaResumo = 'visao' | 'vitais' | 'odonto' | 'timeline' | 'recomendacoes';

/** Tempo da animação "Analisando...": o cálculo é instantâneo, a pausa só dá a sensação de processamento. */
export const ATRASO_ANALISE_MS = 600;

/**
 * Painel "Resumir com IA" do histórico do paciente, usado nas abas de histórico do médico e do dentista.
 *
 * Só apresentação (regra components-nao-injeta-data-access): quem calcula o resumo é a aba, que recebe
 * o evento {@link gerar} e devolve o resultado em {@link resumo}. O botão que abre o painel fica no
 * cabeçalho da aba e chama {@link alternar} pela referência do template.
 */
@Component({
  selector: 'app-resumo-clinico',
  templateUrl: './resumo-clinico.component.html',
  styleUrl: './resumo-clinico.component.scss',
})
export class ResumoClinicoComponent implements OnDestroy {

  /** Registros do histórico já carregados pela aba (só para contar e saber se há o que resumir). */
  @Input() historico: HistoricoCompletoPacienteResponse[] = [];

  /** Resumo calculado pela aba; null enquanto não foi pedido ou se o cálculo falhou. */
  @Input() resumo: ResumoClinico | null = null;

  /** Pede à aba que calcule (ou recalcule) o resumo e o entregue em {@link resumo}. */
  @Output() readonly gerar = new EventEmitter<void>();

  readonly aviso = AVISO_RESUMO;

  gerando = false;
  exibindo = false;
  abaAtiva: AbaResumo = 'visao';
  copia: 'ok' | 'erro' | null = null;

  private timerAnalise?: ReturnType<typeof setTimeout>;
  private timerCopia?: ReturnType<typeof setTimeout>;

  /**
   * Fecha o painel e cancela uma análise pendente. A aba chama ao recarregar o histórico (ex.: prontuário
   * editado), fora da detecção de mudanças: reagir à troca do @Input mudaria o botão do cabeçalho, que é
   * renderizado antes deste componente, no meio do ciclo (NG0100). A aba também zera o resumo dela.
   */
  descartar(): void {
    clearTimeout(this.timerAnalise);
    this.gerando = false;
    this.exibindo = false;
  }

  ngOnDestroy(): void {
    clearTimeout(this.timerAnalise);
    clearTimeout(this.timerCopia);
  }

  /** Há registros para resumir? */
  get disponivel(): boolean {
    return !!this.historico?.length;
  }

  /** Rótulo do botão do cabeçalho conforme o estado do painel. */
  get rotuloBotao(): string {
    if (this.gerando) return 'Analisando...';
    return this.exibindo ? 'Ocultar resumo' : 'Resumir com IA';
  }

  /** Abre o painel (pedindo o resumo na primeira vez) ou fecha. */
  alternar(): void {
    if (this.exibindo) {
      this.exibindo = false;
      return;
    }
    if (this.resumo) {
      this.exibindo = true;
      return;
    }
    this.pedirResumo();
  }

  /** Pede o resumo de novo. */
  regerar(): void {
    this.pedirResumo();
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

  /** Mostra "Analisando..." e, depois da pausa, pede o cálculo à aba (que responde na mesma volta). */
  private pedirResumo(): void {
    if (!this.disponivel || this.gerando) return;
    this.gerando = true;
    this.exibindo = true;
    this.abaAtiva = 'visao';
    this.timerAnalise = setTimeout(() => {
      this.gerar.emit();
      this.gerando = false;
    }, ATRASO_ANALISE_MS);
  }

  private marcarCopia(resultado: 'ok' | 'erro'): void {
    this.copia = resultado;
    clearTimeout(this.timerCopia);
    this.timerCopia = setTimeout(() => (this.copia = null), 2500);
  }
}
