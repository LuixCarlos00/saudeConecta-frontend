import { ControleAcessoApiService } from 'src/app/core/data-access/controle-acesso-api.service';
import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { Usuario } from 'src/app/shared/models/usuario';
import { AuthService } from 'src/app/core/auth/auth.service';
import { AtendimentoProprioService } from 'src/app/core/auth/atendimento-proprio.service';
import { ThemeService } from 'src/app/core/theme/theme.service';
import { Subscription, filter } from 'rxjs';

@Component({
  selector: 'app-barra-Latera',
  templateUrl: './barra-Latera.component.html',
  styleUrls: ['./barra-Latera.component.css'],
})
export class BarraLateraComponent implements OnInit, OnDestroy {


  // Estado do Sidebar
  isExpanded = true;
  isMobileOpen = false;
  isConfigOpen = false;
  isCadastroOpen = false;
  activeRoute = '';
  isDarkMode = false;

  // Dados do usuário
  UsuarioLogado: Usuario = {
    id: 0,
    aud: '',
    exp: '',
    iss: '',
    sub: '',
    nome: ''
  };

  private subscriptions: Subscription[] = [];

  /** Cadastro clínico do gestor logado; o mesmo valor que a agenda usa para filtrar. */
  meuProfissionalId: number | null = null;

  constructor(
    private authService: AuthService,
    private router: Router,
    public ControleAcessoService: ControleAcessoApiService,
    private themeService: ThemeService,
    private atendimentoProprio: AtendimentoProprioService
  ) { }

  ngOnInit(): void {

    // Observar dados do usuário
    const userSub = this.authService.currentUser$.subscribe((usuario) => {
      if (usuario) this.UsuarioLogado = usuario;
    });
    this.subscriptions.push(userSub);

    this.subscriptions.push(this.atendimentoProprio.meuProfissionalId$.subscribe(id => this.meuProfissionalId = id));

    // Observar mudanças de rota para destacar item ativo
    const routeSub = this.router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe((event: any) => {
        this.updateActiveRoute(event.urlAfterRedirects);
      });
    this.subscriptions.push(routeSub);

    // Definir rota inicial
    this.updateActiveRoute(this.router.url);

    // Observar mudanças de tema
    const themeSub = this.themeService.currentTheme$.subscribe(
      (theme) => this.isDarkMode = theme.isDark
    );
    this.subscriptions.push(themeSub);
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  /**
   * Gestor que também atende (liberado pelo dono da conta em Configurações → Atendimento).
   * Usa o cadastro clínico vindo do back, a mesma fonte da agenda: o item só aparece quando o
   * filtro da agenda tem como funcionar.
   */
  gestorAtende(): boolean {
    return this.UsuarioLogado.perfil === 'GESTOR' && this.meuProfissionalId != null;
  }

  /** Abre a agenda já filtrada nas consultas do próprio gestor. */
  abrirMinhaAgenda(): void {
    this.router.navigate(['agenda-calendario'], { queryParams: { minha: 1 } });
    this.activeRoute = 'MinhaAgenda';
    if (this.isMobileOpen) {
      this.closeMobileMenu();
    }
  }

  // Atualiza a rota ativa baseado na URL
  private updateActiveRoute(url: string): void {
    if (url.startsWith('/agenda-calendario') && url.includes('minha=1')) {
      this.activeRoute = 'MinhaAgenda';
      return;
    }
    const routeMap: { [key: string]: string } = {
      '/Dashboard': 'Dashboard',
      '/Prontuario': 'prontuario',
      '/dadospessoais': 'DadosMedicos',
      '/gerenciamento': 'gerenciamento',
      '/Gerenciamento-Usuarios': 'Usuarios',
      '/trocaSenha': 'trocar_senha',
      '/Agenda-Medico': 'AgendaMedico',
      '/agenda-calendario': 'AgendaCalendario',
      '/mensageria': 'Mensageria',
      '/gerenciar-planos': 'GerenciarPlanos',
      '/gestao-assinaturas': 'GestaoAssinaturas',
      '/pendencias-manuais': 'PendenciasManuais',
      '/historico-dados-pessoais': 'Auditoria',
      '/minha-assinatura': 'MinhaAssinatura',
      '/gestao-chamados': 'GestaoChamados',
      '/relatorios': 'Relatorios',
      '/suporte': 'Suporte'
    };

    this.activeRoute = routeMap[url] || '';
  }

  getUserRole(): string {
    return this.ControleAcessoService.getTipoUsuarioDescricao();
  }

  getNomeExibicao(): string {
    // Prioriza o nome do usuário, fallback para o username (login)
    return this.UsuarioLogado.nome || this.UsuarioLogado.sub || 'Usuário';
  }

  // Alterna entre sidebar aberta (expandida) e minimizada
  toggleSidebar(): void {
    this.isExpanded = !this.isExpanded;
    if (!this.isExpanded) {
      this.isConfigOpen = false;
      this.isCadastroOpen = false;
    }
  }

  // Toggle do submenu de configurações
  toggleConfig(): void {
    this.isConfigOpen = !this.isConfigOpen;
  }

  // Abre menu mobile
  openMobileMenu(): void {
    this.isMobileOpen = true;
    this.isExpanded = true;
    document.body.style.overflow = 'hidden';
  }

  // Fecha menu mobile
  closeMobileMenu(): void {
    this.isMobileOpen = false;
    this.isExpanded = false;
    this.isConfigOpen = false;
    this.isCadastroOpen = false;
    document.body.style.overflow = '';
  }

  // Navegação unificada
  navigateTo(rota: string): void {
    const routes: { [key: string]: string } = {
      'Dashboard': 'Dashboard',
      'gerenciamento': 'gerenciamento',
      'cadastroPaciente': 'cadastroPaciente',
      'cadastroMedico': 'cadastroMedico',
      'cadastroSecretaria': 'cadastroSecretaria',
      'Usuarios': 'Gerenciamento-Usuarios',
      'prontuario': 'Prontuario',
      'pacientes': 'Pacientes',
      'DadosMedicos': 'dadospessoais',
      'trocar_senha': 'trocaSenha',
      'sistema': 'sistema',
      'suporte': 'suporte',
      'sobre': 'sobre',
      'AgendaMedico': 'Agenda-Medico',
      'AgendaCalendario': 'agenda-calendario',
      'startconsulta': 'startconsulta',
      'Mensageria': 'mensageria',
      'GerenciarPlanos': 'gerenciar-planos',
      'GestaoAssinaturas': 'gestao-assinaturas',
      'PendenciasManuais': 'pendencias-manuais',
      'Auditoria': 'historico-dados-pessoais',
      'MinhaAssinatura': 'minha-assinatura',
      'GestaoChamados': 'gestao-chamados',
      'Relatorios': 'relatorios'
    };

    const route = routes[rota];
    if (route) {
      this.router.navigate([route]);
      this.activeRoute = rota;

      // Fecha menu mobile após navegação
      if (this.isMobileOpen) {
        this.closeMobileMenu();
      }
    }
  }

  // Fecha sidebar ao pressionar ESC
  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isMobileOpen) {
      this.closeMobileMenu();
    }
  }

  // Verifica se está logado
  estaLogado(): boolean {
    return this.authService.isLoggedIn();
  }

  // Logout
  Deslogar(): void {
    this.closeMobileMenu();
    this.authService.logout();
  }

  // Toggle do tema
  toggleTheme(): void {
    this.themeService.toggleTheme();
  }


  navegarPara(arg0: string) {

    this.router.navigate([arg0]);
  }
}
