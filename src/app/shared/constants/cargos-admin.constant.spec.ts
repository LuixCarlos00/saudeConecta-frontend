import { CARGO_ADMIN } from './cargos-admin.constant';

describe('cargos-admin.constant', () => {
  it('cargo do administrador é Gestor, igual ao perfil do login', () => {
    expect(CARGO_ADMIN).toBe('Gestor');
  });
});
