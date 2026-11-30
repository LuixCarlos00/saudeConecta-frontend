import { Component, Input, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { ConsultaApiService } from 'src/app/core/data-access/consulta-api.service';
import { TipoProntuario } from 'src/app/features/atendimento/data-access/consulta-edicao';
import { EdicaoProntuarioService } from 'src/app/features/atendimento/data-access/edicao-prontuario.service';
import { IALocalService } from 'src/app/features/atendimento/data-access/ia-local.service';
import { ResumoClinico } from 'src/app/features/atendimento/models/resumo-clinico';
import { ResumoClinicoComponent } from 'src/app/features/atendimento/components/resumo-clinico/resumo-clinico.component';
import { HistoricoCompletoPacienteResponse } from 'src/app/shared/models/historico-completo-paciente-response.interface';

@Component({
  selector: 'app-aba-historico',
  
  templateUrl: './aba-historico.component.html',
  styleUrl: '../prontuario-dentista.component.scss',
  host: { style: 'display: block; width: 100%;' },
})
export class AbaHistoricoComponent implements OnInit, OnDestroy {

  @Input() pacienteId: number | undefined;

  /** Tipo de prontuário que esta aba edita. */
  private readonly tipoProntuario: TipoProntuario = 'DENTISTA';

  historicoProntuarios: HistoricoCompletoPacienteResponse[] = [];
  historicoCarregado = false;
  historicoLoading = false;

  /** Painel do resumo rápido: descartado a cada recarga do histórico. */
  @ViewChild('resumoRef') private resumoPainel?: ResumoClinicoComponent;

  /** Resumo calculado sob demanda (botão "Resumir com IA"); null até ser pedido. */
  resumo: ResumoClinico | null = null;

  private readonly destroy$ = new Subject<void>();

  constructor(
    private consultaApi: ConsultaApiService,
    private edicaoProntuario: EdicaoProntuarioService,
    private iaLocal: IALocalService
  ) {}

  ngOnInit(): void {
    if (this.pacienteId && !this.historicoCarregado) {
      this.carregarHistoricoPaciente(this.pacienteId);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private carregarHistoricoPaciente(pacienteId: number): void {
    if (this.historicoCarregado) return;

    this.historicoLoading = true;
    this.resumoPainel?.descartar();
    this.resumo = null;

    this.consultaApi.BuscandoHistoricoDeConsultasDoPaciente(pacienteId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (lista) => {
          this.historicoProntuarios = lista || [];
          this.historicoCarregado = true;
          this.historicoLoading = false;
        },
        error: () => {
          this.historicoProntuarios = [];
          this.historicoCarregado = true;
          this.historicoLoading = false;
        }
      });
  }

  calcularTotalPlanejamentos(planejamentos: any[]): number {
    if (!planejamentos || planejamentos.length === 0) return 0;
    return planejamentos.reduce((sum: number, item: any) => sum + (item.valor || 0), 0);
  }

  formatarOdontograma(dentes: any[]): string {
    if (!dentes || dentes.length === 0) return '';
    return dentes.map(d => {
      let texto = `Dente ${d.numeroFdi}: ${d.status}`;
      if (d.observacao) texto += ` — ${d.observacao}`;
      return texto;
    }).join('; ');
  }

  /**
   * O usuário logado é o dono do prontuário do registro? Só o dono vê o botão de editar no card.
   *
   * @param registro item do histórico
   */
  ehDonoDoProntuario(registro: HistoricoCompletoPacienteResponse): boolean {
    return this.edicaoProntuario.ehDonoDoProntuario(registro.profissionalUsuarioId);
  }

  /**
   * Abre a edição do prontuário do registro. Se o usuário salvar, recarrega o histórico
   * (a tela de edição já mostra a mensagem de sucesso).
   *
   * @param registro item do histórico que o profissional pediu para editar
   */
  editarRegistro(registro: HistoricoCompletoPacienteResponse): void {
    const pacienteId = registro.pacienteId || this.pacienteId;
    if (!pacienteId) return;
    this.edicaoProntuario.editar(this.tipoProntuario, {
      id: registro.consultaId,
      pacienteId,
      profissionalId: registro.profissionalId,
      pacienteNome: registro.pacienteNome,
    }).pipe(takeUntil(this.destroy$)).subscribe(salvou => {
      if (salvou) {
        this.historicoCarregado = false;
        this.carregarHistoricoPaciente(pacienteId);
      }
    });
  }

  /** Calcula o resumo do histórico quando o painel pede (o componente só exibe). */
  gerarResumo(): void {
    try {
      this.resumo = this.iaLocal.analisarHistorico(this.historicoProntuarios, 'dentista');
    } catch (erro) {
      console.error('Falha ao gerar o resumo do histórico:', erro);
      this.resumo = null;
    }
  }
}
