/**
 * Cargo do administrador da clínica: sempre "Gestor", o mesmo nome do perfil escolhido no login.
 * Espelha `CargoAdmin.GESTOR` do back. Antes o cadastro pedia um cargo (Responsável, Diretor(a)...)
 * que não existia como perfil no login; agora nenhuma tela pede o cargo e o back grava este valor.
 */
export const CARGO_ADMIN = 'Gestor';
