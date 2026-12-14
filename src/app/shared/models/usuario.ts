export interface Usuario {
  id: number;
  login?: string;
  status?: number;
  tipoUsuarioNovo?: string;
  nome?: string;
  perfil?: string;
  tipoProfissional?: string;
  /** Claim `atende` do token: clínico, ou gestor que também atende. */
  atende?: boolean;

  // Propriedades JWT (quando usado como token)
  aud?: string;
  exp?: string | number;
  iss?: string;
  sub?: string;
}


