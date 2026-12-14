import { Injectable } from '@angular/core';
import { BehaviorSubject, EMPTY, Subject, catchError, distinctUntilChanged, map, merge, switchMap } from 'rxjs';
import { AuthService } from 'src/app/core/auth/auth.service';
import { AtendimentoGestorApiService } from 'src/app/core/data-access/atendimento-gestor-api.service';

/**
 * Mantém em dia se o gestor logado também atende. O token do login não serve para isso: ele
 * fica com o valor do momento em que a pessoa entrou. Este serviço pergunta ao back ao entrar,
 * a cada carga do app e logo depois de liberar ou desligar, e aplica o resultado no usuário
 * logado (AuthService.aplicarAtendimento). Clínico não consulta: ele sempre atende.
 */
@Injectable({ providedIn: 'root' })
export class AtendimentoProprioService {

  private readonly meuProfissionalIdSubject = new BehaviorSubject<number | null>(null);
  /** Cadastro de profissional ativo do gestor logado (nulo se ele não atende). */
  readonly meuProfissionalId$ = this.meuProfissionalIdSubject.asObservable();

  private iniciado = false;
  private readonly recarregar$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private atendimentoGestorApi: AtendimentoGestorApiService,
  ) { }

  /** Começa a acompanhar o usuário logado. Chamado uma vez na subida do app. */
  iniciar(): void {
    if (this.iniciado) {
      return;
    }
    this.iniciado = true;
    // Uma consulta por usuário (aplicarAtendimento reemite o mesmo usuário) e outra a cada
    // recarregar(). switchMap descarta a resposta pendente quando o usuário muda (logout/troca).
    const usuarioId$ = this.authService.currentUser$.pipe(
      map(u => (u && u.perfil === 'GESTOR' ? u.id : null)),
      distinctUntilChanged(),
    );
    merge(usuarioId$, this.recarregar$.pipe(map(() => this.authService.getCurrentUser()?.perfil === 'GESTOR'
      ? this.authService.getCurrentUser()!.id : null)))
      .pipe(switchMap(id => {
        if (id == null) {
          this.meuProfissionalIdSubject.next(null);
          return EMPTY;
        }
        return this.atendimentoGestorApi.meu().pipe(
          map(r => ({ id, r })),
          // Falhou (rede, plano suspenso): o estado continua como estava
          catchError(() => EMPTY),
        );
      }))
      .subscribe(({ id, r }) => {
        if (this.authService.getCurrentUser()?.id !== id) {
          return;
        }
        this.meuProfissionalIdSubject.next(r.atende ? r.profissionalId : null);
        this.authService.aplicarAtendimento(r.atende, r.tipoProfissional);
      });
  }

  /** Consulta de novo (depois de liberar ou desligar um atendimento). */
  recarregar(): void {
    this.recarregar$.next();
  }

  /** Valor atual do cadastro de profissional do gestor logado. */
  get meuProfissionalId(): number | null {
    return this.meuProfissionalIdSubject.getValue();
  }
}
