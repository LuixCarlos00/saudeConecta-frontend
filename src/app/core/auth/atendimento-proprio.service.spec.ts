import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { AtendimentoProprioService } from './atendimento-proprio.service';

describe('AtendimentoProprioService', () => {
  let usuario$: BehaviorSubject<any>;
  let auth: any;
  let api: any;
  let service: AtendimentoProprioService;

  beforeEach(() => {
    usuario$ = new BehaviorSubject<any>(null);
    auth = {
      currentUser$: usuario$.asObservable(),
      getCurrentUser: () => usuario$.getValue(),
      aplicarAtendimento: jasmine.createSpy('aplicarAtendimento'),
    };
    api = { meu: jasmine.createSpy('meu').and.returnValue(of({ atende: true, profissionalId: 7, tipoProfissional: 'MEDICO' })) };
    service = new AtendimentoProprioService(auth, api);
    service.iniciar();
  });

  it('gestor ao entrar: consulta o back uma vez (mesmo com o usuário reemitido) e aplica', () => {
    usuario$.next({ id: 1, perfil: 'GESTOR' });
    usuario$.next({ id: 1, perfil: 'GESTOR', atende: true });

    expect(api.meu).toHaveBeenCalledTimes(1);
    expect(auth.aplicarAtendimento).toHaveBeenCalledWith(true, 'MEDICO');
    expect(service.meuProfissionalId).toBe(7);
  });

  it('clínico e assistente não consultam', () => {
    usuario$.next({ id: 2, perfil: 'CLINICO' });
    usuario$.next({ id: 3, perfil: 'ASSISTENTE' });
    expect(api.meu).not.toHaveBeenCalled();
  });

  it('recarregar depois de liberar ou desligar: consulta de novo e reflete o desligamento', () => {
    usuario$.next({ id: 1, perfil: 'GESTOR' });
    api.meu.and.returnValue(of({ atende: false, profissionalId: null, tipoProfissional: null }));

    service.recarregar();

    expect(api.meu).toHaveBeenCalledTimes(2);
    expect(auth.aplicarAtendimento).toHaveBeenCalledWith(false, null);
    expect(service.meuProfissionalId).toBeNull();
  });

  it('recarregar com clínico logado não consulta', () => {
    usuario$.next({ id: 2, perfil: 'CLINICO' });
    service.recarregar();
    expect(api.meu).not.toHaveBeenCalled();
  });

  it('sair do sistema limpa o estado e o próximo login consulta de novo', () => {
    usuario$.next({ id: 1, perfil: 'GESTOR' });
    usuario$.next(null);
    expect(service.meuProfissionalId).toBeNull();
    usuario$.next({ id: 1, perfil: 'GESTOR' });
    expect(api.meu).toHaveBeenCalledTimes(2);
  });

  it('resposta atrasada do gestor anterior não cai no próximo usuário', () => {
    const lenta = new Subject<any>();
    api.meu.and.returnValue(lenta.asObservable());
    usuario$.next({ id: 1, perfil: 'GESTOR' });
    usuario$.next(null);
    usuario$.next({ id: 2, perfil: 'CLINICO' });

    lenta.next({ atende: true, profissionalId: 7, tipoProfissional: 'MEDICO' });

    expect(auth.aplicarAtendimento).not.toHaveBeenCalled();
    expect(service.meuProfissionalId).toBeNull();
  });

  it('falha na consulta (ex.: plano suspenso) não quebra e continua funcionando depois', () => {
    api.meu.and.returnValue(throwError(() => new Error('403')));
    usuario$.next({ id: 1, perfil: 'GESTOR' });
    expect(auth.aplicarAtendimento).not.toHaveBeenCalled();

    api.meu.and.returnValue(of({ atende: true, profissionalId: 7, tipoProfissional: 'MEDICO' }));
    service.recarregar();
    expect(service.meuProfissionalId).toBe(7);
  });
});
