import { HttpClient, HttpContext } from '@angular/common/http';
import { SEM_AVISO_403 } from 'src/app/core/http/interceptors/error.interceptor';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

/** Um gestor da clínica e se ele também atende como clínico. */
export interface GestorAtendimento {
  adminId: number;
  nome: string;
  /** Dono da conta (quem criou a organização). */
  dono: boolean;
  atende: boolean;
  profissionalId: number | null;
  tipoProfissional: string | null;
  especialidade: string | null;
  registroConselho: string | null;
  tempoConsultaMinutos: number | null;
  valorConsulta: number | null;
  /** Consultas agendadas ou confirmadas dele a partir de agora. */
  consultasFuturas: number;
}

/** Resposta da aba Atendimento em Configurações. */
export interface AtendimentoGestores {
  /** Só o dono da conta libera ou desliga o atendimento. */
  podeGerenciar: boolean;
  /** Todos os gestores para o dono; só o próprio para os demais. */
  gestores: GestorAtendimento[];
  /** Cadastro de profissional ativo do gestor logado (nulo se ele não atende). */
  meuProfissionalId: number | null;
}

/** Dados clínicos para liberar o atendimento de um gestor. */
export interface HabilitarAtendimentoGestor {
  tipoProfissional: string;
  especialidade?: string | null;
  registroConselho: string;
  tempoConsultaMinutos?: number | null;
  valorConsulta?: number | null;
}

/** Situação de atendimento do próprio gestor logado. */
export interface MeuAtendimento {
  atende: boolean;
  profissionalId: number | null;
  /** MEDICO ou DENTISTA (nulo quando não atende). */
  tipoProfissional: string | null;
}

/**
 * Gestor que também atende: o dono da conta libera o atendimento em Configurações e o gestor
 * passa a ter agenda própria e a iniciar consultas com o mesmo login.
 */
@Injectable({ providedIn: 'root' })
export class AtendimentoGestorApiService {

  private readonly apiUrl = `${environment.apiUrl}/administrador/atendimento`;

  constructor(private http: HttpClient) { }

  /**
   * Lista a situação do atendimento dos gestores.
   *
   * @returns gestores, se o logado pode gerenciar e o profissional do logado
   */
  listar(): Observable<AtendimentoGestores> {
    return this.http.get<AtendimentoGestores>(this.apiUrl);
  }

  /**
   * Situação de atendimento do gestor logado, lida do back a cada carga (não do token).
   *
   * @returns se atende, o id do cadastro de profissional e o tipo
   */
  meu(): Observable<MeuAtendimento> {
    // Roda em toda carga: com o plano suspenso o 403 não pode virar aviso nem redirecionar
    return this.http.get<MeuAtendimento>(`${this.apiUrl}/meu`, { context: new HttpContext().set(SEM_AVISO_403, true) });
  }

  /**
   * Libera (ou atualiza) o atendimento de um gestor. Só o dono da conta; ocupa vaga do plano.
   *
   * @param adminId id do cadastro de administrador do gestor
   * @param dados   dados clínicos
   * @returns situação atualizada do gestor
   */
  habilitar(adminId: number, dados: HabilitarAtendimentoGestor): Observable<GestorAtendimento> {
    return this.http.put<GestorAtendimento>(`${this.apiUrl}/${adminId}`, dados);
  }

  /**
   * Desliga o atendimento de um gestor. Consultas e prontuários já feitos continuam.
   *
   * @param adminId id do cadastro de administrador do gestor
   * @returns situação atualizada do gestor
   */
  desabilitar(adminId: number): Observable<GestorAtendimento> {
    return this.http.delete<GestorAtendimento>(`${this.apiUrl}/${adminId}`);
  }
}
