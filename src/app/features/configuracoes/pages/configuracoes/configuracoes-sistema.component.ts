import { Component, OnInit, OnDestroy } from '@angular/core';
import { ThemeService, ThemeType, ThemeConfig, Theme } from 'src/app/core/theme/theme.service';
import { ConfiguracaoGraficoDashboardService } from 'src/app/core/data-access/configuracao-grafico-dashboard.service';
import {
  ConfiguracaoGraficoDashboard,
  AtualizarConfiguracaoGraficoRequest
} from 'src/app/shared/models/configuracao-grafico-dashboard.interface';
import {
  ConfiguracaoCardService,
  ConfiguracaoCardResponse,
  AtualizarConfiguracaoCardRequest
} from 'src/app/core/data-access/configuracao-card.service';
import { ProcedimentoPadraoApiService } from 'src/app/core/data-access/procedimento-padrao-api.service';
import { UsuarioApiService } from 'src/app/core/data-access/usuario-api.service';
import { AuthService } from 'src/app/core/auth/auth.service';
import { AtendimentoProprioService } from 'src/app/core/auth/atendimento-proprio.service';
import { Subscription } from 'rxjs';
import { NotificacaoService } from 'src/app/core/notificacao/notificacao.service';

@Component({
  selector: 'app-configuracoes-sistema',
  templateUrl: './configuracoes-sistema.component.html',
  styleUrls: ['./configuracoes-sistema.component.css']
})
export class ConfiguracoesSistemaComponent implements OnInit, OnDestroy {

  availableThemes: ThemeConfig[] = [];
  currentTheme: ThemeType = 'light';
  activeTab = 'graficos';
  configuracoes: ConfiguracaoGraficoDashboard[] = [];
  configuracoesCards: ConfiguracaoCardResponse[] = [];
  loading = false;
  loadingCards = false;

  // Planejamentos
  isProfissional = false;
  profissionalId: number | null = null;
  procedimentosPadrao: any[] = [];
  loadingProcedimentos = false;
  editandoId: number | null = null;
  editandoNome = '';
  editandoValor: number | null = null;
  novoProcedimento = { nomeProcedimento: '', valorPadrao: 0 };
  mostrarFormNovo = false;
  termoPesquisa = '';

  private themeSubscription?: Subscription;
  private atendimentoSubscription?: Subscription;

  constructor(
    private notificacao: NotificacaoService,
    public themeService: ThemeService,
    private configuracaoGraficoService: ConfiguracaoGraficoDashboardService,
    private configuracaoCardService: ConfiguracaoCardService,
    private procedimentoPadraoService: ProcedimentoPadraoApiService,
    private usuarioApiService: UsuarioApiService,
    private authService: AuthService,
    private atendimentoProprio: AtendimentoProprioService
  ) {
    this.availableThemes = this.themeService.availableThemes;
  }

  ngOnInit(): void {
    this.themeSubscription = this.themeService.currentTheme$.subscribe(
      (theme: Theme) => this.currentTheme = theme.isDark ? 'dark-blue' : 'light'
    );
    this.carregarConfiguracoes();
    this.carregarConfiguracoesCards();
    this.verificarProfissional();
  }

  ngOnDestroy(): void {
    this.themeSubscription?.unsubscribe();
    this.atendimentoSubscription?.unsubscribe();
  }

  selectTheme(themeId: ThemeType): void { this.themeService.setTheme(themeId); }
  isThemeSelected(themeId: ThemeType): boolean { return this.currentTheme === themeId; }
  setActiveTab(tab: 'temas' | 'graficos' | 'cards' | 'planejamentos' | 'atendimento'): void { this.activeTab = tab; }

  carregarConfiguracoes(): void {
    this.loading = true;
    // O backend extrai o usuário do JWT — nenhum parâmetro extra no frontend
    this.configuracaoGraficoService.listarConfiguracoes().subscribe({
      next: (configs) => {
        if (!configs || configs.length === 0) {
          this.inicializarConfiguracoesAutomaticamente();
        } else {
          this.configuracoes = configs;
          this.loading = false;
        }
      },
      error: () => {
        this.loading = false;
        this.mostrarErro('Não foi possível carregar as configurações dos gráficos');
      }
    });
  }

  private inicializarConfiguracoesAutomaticamente(): void {
    this.configuracaoGraficoService.inicializarConfiguracoes().subscribe({
      next: (configs) => {
        this.configuracoes = configs;
        this.loading = false;
        this.notificacao.fire({
          icon: 'info',
          title: 'Configurações Inicializadas',
          text: 'Ative os gráficos que deseja visualizar no dashboard.',
          confirmButtonColor: '#0066CC',
          timer: 4000
        });
      },
      error: () => {
        this.loading = false;
        this.mostrarErro('Não foi possível inicializar as configurações');
      }
    });
  }

  toggleGrafico(config: ConfiguracaoGraficoDashboard): void {
    const request: AtualizarConfiguracaoGraficoRequest = {
      tipoGrafico: config.tipoGrafico,
      ativo: !config.ativo,
      ordemExibicao: config.ordemExibicao
    };
    this.configuracaoGraficoService.atualizarConfiguracao(config.id, request).subscribe({
      next: (updated) => {
        const i = this.configuracoes.findIndex(c => c.id === updated.id);
        if (i !== -1) { this.configuracoes[i] = updated; }
        this.notificacao.fire({ icon: 'success', title: `Gráfico ${updated.ativo ? 'ativado' : 'desativado'}`, timer: 2000, showConfirmButton: false });
      },
      error: () => this.mostrarErro('Não foi possível atualizar a configuração')
    });
  }

  salvarConfiguracoes(): void {
    this.loading = true;
    const requests: AtualizarConfiguracaoGraficoRequest[] = this.configuracoes.map(c => ({
      tipoGrafico: c.tipoGrafico, ativo: c.ativo, ordemExibicao: c.ordemExibicao
    }));
    this.configuracaoGraficoService.atualizarMultiplasConfiguracoes(requests).subscribe({
      next: (updated) => {
        this.configuracoes = updated;
        this.loading = false;
        this.notificacao.fire({ icon: 'success', title: 'Configurações salvas', timer: 2000, showConfirmButton: false });
      },
      error: () => { this.loading = false; this.mostrarErro('Não foi possível salvar'); }
    });
  }

  resetarConfiguracoes(): void {
    this.notificacao.fire({
      icon: 'warning',
      title: 'Confirmar Reset',
      text: 'Deseja realmente resetar todas as configurações para o padrão?',
      showCancelButton: true,
      confirmButtonColor: '#0066CC',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sim, resetar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (!result.isConfirmed) { return; }
      this.loading = true;
      this.configuracaoGraficoService.resetarConfiguracoesParaPadrao().subscribe({
        next: () => {
          this.carregarConfiguracoes();
          this.notificacao.fire({ icon: 'success', title: 'Configurações resetadas', timer: 2000, showConfirmButton: false });
        },
        error: () => { this.loading = false; this.mostrarErro('Não foi possível resetar'); }
      });
    });
  }

  getGraficoIcon(tipo: string): string {
    const icons: Record<string, string> = {
      'CONSULTAS_POR_PERIODO': 'fa-chart-line',
      'AGENDAMENTOS_DIAS_SEMANA': 'fa-calendar-days',
      'SALDO_FINANCEIRO': 'fa-dollar-sign',
      'MEDICOS_POR_ESPECIALIDADE': 'fa-user-doctor',
      'MEDIA_TEMPO_CONSULTA': 'fa-clock',
      'AGENDAMENTOS_MEDICO_PERIODO': 'fa-calendar-week',
    };
    return icons[tipo] ?? 'fa-chart-bar';
  }

  // ── Configurações de Cards ────────────────────────────────────────────────

  carregarConfiguracoesCards(): void {
    this.loadingCards = true;
    this.configuracaoCardService.listarConfiguracoes().subscribe({
      next: (configs) => {
        if (!configs || configs.length === 0) {
          this.inicializarConfiguracoesCardsAutomaticamente();
        } else {
          this.configuracoesCards = configs;
          this.loadingCards = false;
        }
      },
      error: () => {
        this.loadingCards = false;
        this.mostrarErro('Não foi possível carregar as configurações dos cards');
      }
    });
  }

  private inicializarConfiguracoesCardsAutomaticamente(): void {
    this.configuracaoCardService.inicializarConfiguracoes().subscribe({
      next: (configs) => {
        this.configuracoesCards = configs;
        this.loadingCards = false;
        this.notificacao.fire({
          icon: 'info',
          title: 'Configurações Inicializadas',
          text: 'Selecione quais cards deseja visualizar no dashboard.',
          confirmButtonColor: '#0066CC',
          timer: 4000
        });
      },
      error: () => {
        this.loadingCards = false;
        this.mostrarErro('Não foi possível inicializar as configurações de cards');
      }
    });
  }

  toggleCard(config: ConfiguracaoCardResponse): void {
    const request: AtualizarConfiguracaoCardRequest = {
      tipoCard: config.tipoCard,
      ativo: !config.ativo,
      ordemExibicao: config.ordemExibicao
    };
    this.configuracaoCardService.atualizarConfiguracao(config.id, request).subscribe({
      next: (updated) => {
        const i = this.configuracoesCards.findIndex(c => c.id === updated.id);
        if (i !== -1) { this.configuracoesCards[i] = updated; }
        this.notificacao.fire({ icon: 'success', title: `Card ${updated.ativo ? 'ativado' : 'desativado'}`, timer: 2000, showConfirmButton: false });
      },
      error: () => this.mostrarErro('Não foi possível atualizar a configuração do card')
    });
  }

  salvarConfiguracoesCards(): void {
    this.loadingCards = true;
    const requests: AtualizarConfiguracaoCardRequest[] = this.configuracoesCards.map(c => ({
      tipoCard: c.tipoCard, ativo: c.ativo, ordemExibicao: c.ordemExibicao
    }));
    this.configuracaoCardService.atualizarMultiplasConfiguracoes(requests).subscribe({
      next: (updated) => {
        this.configuracoesCards = updated;
        this.loadingCards = false;
        this.notificacao.fire({ icon: 'success', title: 'Configurações salvas', timer: 2000, showConfirmButton: false });
      },
      error: () => { this.loadingCards = false; this.mostrarErro('Não foi possível salvar'); }
    });
  }

  resetarConfiguracoesCards(): void {
    this.notificacao.fire({
      icon: 'warning',
      title: 'Confirmar Reset',
      text: 'Deseja realmente exibir todos os cards no dashboard?',
      showCancelButton: true,
      confirmButtonColor: '#0066CC',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sim, resetar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (!result.isConfirmed) { return; }
      this.loadingCards = true;
      this.configuracaoCardService.resetarConfiguracoesParaPadrao().subscribe({
        next: () => {
          this.carregarConfiguracoesCards();
          this.notificacao.fire({ icon: 'success', title: 'Configurações resetadas', timer: 2000, showConfirmButton: false });
        },
        error: () => { this.loadingCards = false; this.mostrarErro('Não foi possível resetar'); }
      });
    });
  }

  getCardIcon(tipo: string): string {
    const icons: Record<string, string> = {
      'CONSULTAS_HOJE':        'fa-calendar-check',
      'CONSULTAS_ATENDIDAS':   'fa-user-check',
      'CONSULTAS_AGUARDANDO':  'fa-clock',
      'MEDICOS_ATIVOS':        'fa-user-doctor',
      'CONSULTAS_SEMANA':      'fa-calendar-week',
      'CANCELADOS_SEMANA':     'fa-calendar-xmark',
      'CONFIRMADOS_SEMANA':    'fa-calendar-check',
      // SuperAdmin
      'CONSULTAS_HOJE_GLOBAL':  'fa-globe',
      'CONSULTAS_SEMANA_GLOBAL':'fa-earth-americas',
      'MEDICOS_ATIVOS_GLOBAL':  'fa-users',
      // Profissional
      'MINHAS_CONSULTAS_HOJE':      'fa-calendar-day',
      'MINHAS_CONSULTAS_ATENDIDAS': 'fa-circle-check',
      'MINHAS_CONSULTAS_AGUARDANDO':'fa-hourglass-half',
      'MINHAS_CONSULTAS_SEMANA':    'fa-calendar-week',
    };
    return icons[tipo] ?? 'fa-grid-2';
  }

  private mostrarErro(texto: string): void {
    this.notificacao.fire({ icon: 'error', title: 'Erro', text: texto, confirmButtonColor: '#0066CC' });
  }

  // ── Planejamentos (Procedimentos Padrão) ──────────────────────────────────

  /** Aba "Atendimento" (gestor que também atende): visível para os gestores da clínica. */
  get podeVerAbaAtendimento(): boolean {
    return this.authService.isOrgAdmin();
  }

  private verificarProfissional(): void {
    // Gestor que também atende: o perfil completo dele traz só o cadastro de admin, então o id
    // do profissional vem da aba Atendimento
    if (this.authService.getCurrentUser()?.perfil === 'GESTOR') {
      // Acompanha a liberação: a aba Planejamentos aparece assim que o dono liberar o atendimento
      this.atendimentoSubscription = this.atendimentoProprio.meuProfissionalId$.subscribe(id => {
        this.profissionalId = id;
        this.isProfissional = id != null;
        // Desligou o próprio atendimento com a aba aberta: a aba some, o conteúdo também
        if (id == null && this.activeTab === 'planejamentos') {
          this.activeTab = 'graficos';
        }
      });
      return;
    }
    if (!this.authService.isClinico()) {
      this.isProfissional = false;
      return;
    }

    // Se for CLINICO, busca o ID do profissional
    const usuario = this.authService.getCurrentUser();
    if (!usuario?.id) {
      return;
    }

    this.usuarioApiService.buscarPerfilCompleto(usuario.id).subscribe({
      next: (dados: any) => {
        if (dados.profissional?.id) {
          this.isProfissional = true;
          this.profissionalId = dados.profissional.id;
        } else {
          this.isProfissional = false;
        }
      },
      error: (error) => {
        console.error('Erro ao buscar perfil:', error);
        this.isProfissional = false;
      }
    });
  }

  carregarProcedimentosPadrao(): void {
    if (!this.profissionalId) return;
    this.loadingProcedimentos = true;
    this.procedimentoPadraoService.listarTodosPorProfissional(this.profissionalId).subscribe({
      next: (lista) => {
        this.procedimentosPadrao = lista;
        this.loadingProcedimentos = false;
      },
      error: () => {
        this.loadingProcedimentos = false;
        this.mostrarErro('Não foi possível carregar os procedimentos');
      }
    });
  }

  abrirFormNovo(): void {
    this.mostrarFormNovo = true;
    this.novoProcedimento = { nomeProcedimento: '', valorPadrao: 0 };
  }

  fecharFormNovo(): void {
    this.mostrarFormNovo = false;
  }

  criarProcedimento(): void {
    if (!this.novoProcedimento.nomeProcedimento.trim() || !this.profissionalId) {
      this.mostrarErro('Informe o nome do procedimento');
      return;
    }
    this.procedimentoPadraoService.criar(this.profissionalId, this.novoProcedimento).subscribe({
      next: (criado) => {
        this.procedimentosPadrao.push(criado);
        this.mostrarFormNovo = false;
        this.novoProcedimento = { nomeProcedimento: '', valorPadrao: 0 };
        this.notificacao.fire({ icon: 'success', title: 'Procedimento cadastrado', timer: 2000, showConfirmButton: false });
      },
      error: () => this.mostrarErro('Erro ao cadastrar procedimento')
    });
  }

  iniciarEdicao(proc: any): void {
    this.editandoId = proc.id;
    this.editandoNome = proc.nomeProcedimento;
    this.editandoValor = proc.valorPadrao;
  }

  cancelarEdicao(): void {
    this.editandoId = null;
    this.editandoNome = '';
    this.editandoValor = null;
  }

  salvarEdicao(proc: any): void {
    if (!this.editandoNome.trim()) {
      this.mostrarErro('Informe o nome do procedimento');
      return;
    }
    this.procedimentoPadraoService.atualizar(proc.id, {
      nomeProcedimento: this.editandoNome,
      valorPadrao: this.editandoValor || 0
    }).subscribe({
      next: (atualizado) => {
        proc.nomeProcedimento = atualizado.nomeProcedimento;
        proc.valorPadrao = atualizado.valorPadrao;
        this.cancelarEdicao();
        this.notificacao.fire({ icon: 'success', title: 'Procedimento atualizado', timer: 2000, showConfirmButton: false });
      },
      error: () => this.mostrarErro('Erro ao atualizar procedimento')
    });
  }

  toggleProcedimento(proc: any): void {
    this.procedimentoPadraoService.toggleAtivo(proc.id).subscribe({
      next: (atualizado) => {
        proc.ativo = atualizado.ativo;
        this.notificacao.fire({
          icon: 'success',
          title: `Procedimento ${atualizado.ativo ? 'ativado' : 'bloqueado'}`,
          timer: 2000,
          showConfirmButton: false
        });
      },
      error: () => this.mostrarErro('Erro ao alterar status do procedimento')
    });
  }

  get totalProcedimentos(): number { return this.procedimentosPadrao.length; }
  get ativosProcedimentos(): number { return this.procedimentosPadrao.filter(p => p.ativo).length; }
  get inativosProcedimentos(): number { return this.procedimentosPadrao.filter(p => !p.ativo).length; }

  get procedimentosFiltrados(): any[] {
    if (!this.termoPesquisa || this.termoPesquisa.trim() === '') {
      return this.procedimentosPadrao;
    }
    const termo = this.termoPesquisa.toLowerCase().trim();
    return this.procedimentosPadrao.filter(proc =>
      proc.nomeProcedimento.toLowerCase().includes(termo)
    );
  }

  limparPesquisa(): void {
    this.termoPesquisa = '';
  }
}
