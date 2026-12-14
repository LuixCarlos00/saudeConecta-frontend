import { Injectable, OnDestroy } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, Subject, takeUntil, tap } from 'rxjs';
import { jwtDecode } from 'jwt-decode';

import { ApiUrlService } from '../http/api-url.service';
import { API_ENDPOINTS } from '../../shared/constants/api-endpoints.constant';
import { Role, ALLOWED_ROLES, isValidRole } from '../../shared/constants/roles.constant';

/**
 * Interface para dados decodificados do token JWT
 */
export interface DecodedToken {
  id: number;
  sub: string;
  aud: string;
  exp: number;
  iss: string;
  organizacaoId?: number;
  tipoUsuario?: number;
  perfil?: string;
  tipoProfissional?: string;
  nome?: string;
  /** Atende pacientes: clínico, ou gestor com atendimento liberado pelo dono da conta. */
  atende?: boolean;
  /** true no primeiro acesso: o back só aceita a troca da própria senha até ela ser feita. */
  deveTrocarSenha?: boolean;
}

/**
 * Interface para credenciais de login
 */
export interface LoginCredentials {
  login: string;
  senha: string;
}

/**
 * Interface para resposta de login
 */
export interface LoginResponse {
  token: string;
  usuarioView?: {
    id: number;
    login: string;
    roles: string;
  };
}

/**
 * Chaves de armazenamento local
 */
const STORAGE_KEYS = {
  TOKEN: 'authToken'
} as const;

/**
 * Serviço de autenticação centralizado
 * Gerencia login, logout, tokens e estado do usuário
 */
@Injectable({
  providedIn: 'root'
})
export class AuthService implements OnDestroy {

  private readonly destroy$ = new Subject<void>();
  private readonly apiUrl: string;

  // Estado do usuário logado
  private readonly currentUserSubject = new BehaviorSubject<DecodedToken | null>(null);
  readonly currentUser$ = this.currentUserSubject.asObservable();

  // Estado de autenticação
  private readonly isAuthenticatedSubject = new BehaviorSubject<boolean>(false);
  readonly isAuthenticated$ = this.isAuthenticatedSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private apiUrlService: ApiUrlService
  ) {
    this.apiUrl = this.apiUrlService.getUrl();
    this.initializeAuthState();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * Inicializa o estado de autenticação ao carregar o serviço
   */
  private initializeAuthState(): void {
    const token = this.getToken();
    if (token && this.isTokenValid(token)) {
      this.decodeAndSetUser(token);
      this.isAuthenticatedSubject.next(true);
    } else {
      this.clearAuthState();
    }
  }

  // ========== Métodos de Login/Logout ==========

  /**
   * Realiza login do usuário
   */
  login(credentials: LoginCredentials): Observable<HttpResponse<LoginResponse>> {
    return this.http.post<LoginResponse>(
      `${this.apiUrl}${API_ENDPOINTS.AUTH.LOGIN}`,
      credentials,
      { observe: 'response' }
    );
  }

  /**
   * Solicita a recuperação de senha por e-mail.
   * @param dados objeto com o e-mail informado (ex.: `{ email }`)
   * @returns resposta do back (pode trazer `message`)
   */
  esqueciMinhaSenha(dados: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/Home/esqueciMinhaSenha`, dados);
  }

  /**
   * Valida o token do link de redefinição de senha (público, sem JWT).
   * @param token token recebido no link enviado por e-mail
   * @returns `{ message }` quando o token é válido; erro 400 quando inválido, expirado ou já usado
   */
  validarTokenRedefinicao(token: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/Home/redefinirSenha/validar`, { token });
  }

  /**
   * Define a nova senha a partir do token do link de redefinição (público, sem JWT).
   * @param token token recebido no link enviado por e-mail
   * @param novaSenha nova senha (mínimo 8 e máximo 100 caracteres)
   * @returns `{ message }` em caso de sucesso; erro 400 para token inválido/expirado/usado ou senha fraca
   */
  redefinirSenha(token: string, novaSenha: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/Home/redefinirSenha`, { token, novaSenha });
  }

  /**
   * Processa resposta de login bem-sucedido
   */
  handleLoginSuccess(token: string): boolean {
    this.saveToken(token);
    const decoded = this.decodeAndSetUser(token);

    if (!decoded) {
      this.clearAuthState();
      return false;
    }

    // Verifica se a role é permitida
    if (!this.hasAllowedRole(decoded.aud)) {
      this.clearAuthState();
      return false;
    }

    this.isAuthenticatedSubject.next(true);
    return true;
  }

  /**
   * Realiza logout do usuário
   */
  logout(): void {
    this.clearAuthState();
    this.router.navigate(['/login']);
  }

  /**
   * Limpa todo o estado de autenticação
   */
  private clearAuthState(): void {
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
    this.currentUserSubject.next(null);
    this.isAuthenticatedSubject.next(false);
  }

  // ========== Métodos de Token ==========

  /**
   * Salva token no localStorage
   */
  saveToken(token: string): void {
    localStorage.setItem(STORAGE_KEYS.TOKEN, token);
  }

  /**
   * Obtém token do localStorage
   */
  getToken(): string {
    return localStorage.getItem(STORAGE_KEYS.TOKEN) ?? '';
  }

  /**
   * Verifica se existe token
   */
  hasToken(): boolean {
    return !!localStorage.getItem(STORAGE_KEYS.TOKEN);
  }

  /**
   * Verifica se o token é válido (não expirado)
   */
  isTokenValid(token: string): boolean {
    if (!token) {
      return false;
    }

    try {
      const decoded = jwtDecode<DecodedToken>(token);
      const currentTime = Math.floor(Date.now() / 1000);
      return decoded.exp > currentTime;
    } catch (error) {
      console.error('[AuthService] Erro ao validar token:', error);
      return false;
    }
  }

  /**
   * Decodifica token e atualiza estado do usuário
   */
  private decodeAndSetUser(token: string): DecodedToken | null {
    try {
      const decoded = jwtDecode<DecodedToken>(token);
      this.currentUserSubject.next(decoded);
      return decoded;
    } catch (error) {
      console.error('[AuthService] Erro ao decodificar token:', error);
      return null;
    }
  }

  // ========== Métodos de Verificação ==========

  /**
   * Verifica se o usuário está autenticado (token válido)
   */
  isAuthenticated(): boolean {
    const token = this.getToken();
    return this.hasToken() && this.isTokenValid(token);
  }

  /**
   * Verifica se o usuário está logado (alias para isAuthenticated)
   */
  isLoggedIn(): boolean {
    return this.isAuthenticated();
  }

  /**
   * Obtém a role do usuário atual
   */
  getUserRole(): string {
    let user = this.currentUserSubject.getValue();
    
    // Se não tem usuário no subject mas tem token, tenta decodificar
    if (!user && this.hasToken()) {
      const token = this.getToken();
      if (this.isTokenValid(token)) {
        user = this.decodeAndSetUser(token);
      }
    }
    
    return user?.aud ?? '';
  }

  /**
   * Verifica se a role é permitida no sistema
   */
  hasAllowedRole(role: string): boolean {
    // Verifica se contém alguma das roles permitidas (baseado em TipoUsuarioNovo)
    return role.includes('ROLE_SUPER_ADMIN') || 
           role.includes('ROLE_ADMIN') || 
           role.includes('ROLE_PROFISSIONAL') || 
           role.includes('ROLE_RECEPCIONISTA');
  }

  /**
   * Verifica se o usuário tem uma role específica
   */
  hasRole(role: Role): boolean {
    return this.getUserRole() === role;
  }

  /**
   * Verifica se o usuário é administrador
   */
  isAdmin(): boolean {
    return this.hasRole(Role.ADMIN);
  }

  /**
   * Verifica se o usuário é médico
   */
  isDoctor(): boolean {
    return this.hasRole(Role.DOCTOR);
  }

  /**
   * Verifica se o usuário é secretária
   */
  isSecretary(): boolean {
    return this.hasRole(Role.SECRETARY);
  }

  /**
   * Obtém dados do usuário atual
   */
  getCurrentUser(): DecodedToken | null {
    return this.currentUserSubject.getValue();
  }

  /**
   * Indica se o login atual é um primeiro acesso, em que a senha recebida por e-mail
   * precisa ser trocada antes de usar o sistema.
   * @returns true quando o token foi emitido com a troca de senha pendente
   */
  deveTrocarSenha(): boolean {
    return this.getCurrentUser()?.deveTrocarSenha === true;
  }

  /**
   * Obtém o ID da organização do usuário atual
   */
  getOrganizacaoId(): number | null {
    const user = this.getCurrentUser();
    return user?.organizacaoId ?? null;
  }

  /**
   * Obtém o perfil do usuário atual
   */
  getUserProfile(): string {
    const user = this.getCurrentUser();
    return user?.perfil ?? '';
  }

  /**
   * Verifica se o usuário tem um perfil específico
   */
  hasProfile(profile: string): boolean {
    const currentProfile = this.getUserProfile();
    return currentProfile === profile;
  }

  /**
   * Verifica se o usuário é CLINICO
   */
  isClinico(): boolean {
    return this.hasProfile('CLINICO');
  }

  /**
   * Indica se o usuário logado atende pacientes (agenda própria, iniciar consulta, prontuário).
   * Clínico sempre atende; o gestor só quando o dono da conta liberou o atendimento dele em
   * Configurações. Para o gestor o valor vem do back na carga do app e logo depois de liberar ou
   * desligar (AtendimentoProprioService), então muda sem precisar sair e entrar.
   *
   * @returns true para clínico ou gestor que também atende
   */
  atendeComoClinico(): boolean {
    return this.isClinico() || this.getCurrentUser()?.atende === true;
  }

  /**
   * Atualiza no usuário logado se ele atende e o tipo (MEDICO/DENTISTA), sem trocar o token.
   * Menu, agenda e botão "Iniciar" leem o usuário logado e mudam na hora.
   *
   * @param atende           se o gestor tem atendimento liberado
   * @param tipoProfissional MEDICO, DENTISTA ou nulo
   */
  aplicarAtendimento(atende: boolean, tipoProfissional: string | null): void {
    const usuario = this.currentUserSubject.getValue();
    if (!usuario) {
      return;
    }
    const tipo = tipoProfissional ?? undefined;
    if (usuario.atende === atende && usuario.tipoProfissional === tipo) {
      return;
    }
    this.currentUserSubject.next({ ...usuario, atende, tipoProfissional: tipo });
  }

  /**
   * Obtém a especialização do clínico logado (MEDICO ou DENTISTA).
   *
   * @returns tipo do profissional ou string vazia quando não aplicável
   */
  getTipoProfissional(): string {
    return this.getCurrentUser()?.tipoProfissional ?? '';
  }

  /**
   * Verifica se o clínico logado é médico.
   *
   * @returns true quando o tipo profissional é MEDICO
   */
  isMedico(): boolean {
    return this.getTipoProfissional() === 'MEDICO';
  }

  /**
   * Verifica se o clínico logado é dentista.
   *
   * @returns true quando o tipo profissional é DENTISTA
   */
  isDentista(): boolean {
    return this.getTipoProfissional() === 'DENTISTA';
  }

  /**
   * Verifica se é super admin (sem organização)
   */
  isSuperAdmin(): boolean {
    const role = this.getUserRole();
    return role.includes('ROLE_SUPER_ADMIN');
  }

  /**
   * Verifica se é admin de organização
   */
  isOrgAdmin(): boolean {
    const role = this.getUserRole();
    return role.includes('ROLE_ADMIN') && !role.includes('ROLE_SUPER_ADMIN');
  }

  /**
   * Verifica se é profissional
   */
  isProfissional(): boolean {
    const role = this.getUserRole();
    return role.includes('ROLE_PROFISSIONAL');
  }

  /**
      * Verifica se é recepcionista
      */
     isRecepcionista(): boolean {
       const role = this.getUserRole();
       return role.includes('ROLE_RECEPCIONISTA');
     }

  // ========== Métodos de API ==========
}
