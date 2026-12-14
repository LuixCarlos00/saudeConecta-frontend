import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AtendimentoGestorApiService, GestorAtendimento } from 'src/app/core/data-access/atendimento-gestor-api.service';
import { AtendimentoProprioService } from 'src/app/core/auth/atendimento-proprio.service';
import { EspecialidadeApiService } from 'src/app/core/data-access/especialidade-api.service';
import { NotificacaoService } from 'src/app/core/notificacao/notificacao.service';
import { IMPORTS_TESTE_PADRAO, SCHEMAS_TESTE_PADRAO } from 'src/app/testing/configuracao-teste';
import { AtendimentoGestoresComponent } from './atendimento-gestores.component';

describe('AtendimentoGestoresComponent (aba Atendimento)', () => {
  let fixture: ComponentFixture<AtendimentoGestoresComponent>;
  let component: AtendimentoGestoresComponent;
  let api: jasmine.SpyObj<AtendimentoGestorApiService>;
  let proprio: jasmine.SpyObj<AtendimentoProprioService>;
  let notificacao: jasmine.SpyObj<NotificacaoService>;

  const bianca: GestorAtendimento = {
    adminId: 1, nome: 'Bianca', dono: true, atende: false, profissionalId: null, tipoProfissional: null,
    especialidade: null, registroConselho: null, tempoConsultaMinutos: null, valorConsulta: null, consultasFuturas: 0,
  };
  const gustavo: GestorAtendimento = {
    ...bianca, adminId: 2, nome: 'Gustavo', dono: false, atende: true, profissionalId: 27,
    tipoProfissional: 'DENTISTA', especialidade: 'Endodontia', registroConselho: 'CRO-9', tempoConsultaMinutos: 40, valorConsulta: 200,
  };

  function montar(podeGerenciar = true): void {
    api = jasmine.createSpyObj('AtendimentoGestorApiService', ['listar', 'habilitar', 'desabilitar']);
    api.listar.and.returnValue(of({ podeGerenciar, gestores: [bianca, gustavo], meuProfissionalId: null }));
    api.habilitar.and.returnValue(of({ ...bianca, atende: true }));
    api.desabilitar.and.returnValue(of({ ...gustavo, atende: false }));
    proprio = jasmine.createSpyObj('AtendimentoProprioService', ['recarregar']);
    notificacao = jasmine.createSpyObj('NotificacaoService', ['fire', 'showError', 'showSuccessToast']);
    notificacao.fire.and.returnValue(Promise.resolve({ isConfirmed: true } as any));

    TestBed.configureTestingModule({
      declarations: [AtendimentoGestoresComponent],
      imports: IMPORTS_TESTE_PADRAO,
      schemas: SCHEMAS_TESTE_PADRAO,
      providers: [
        { provide: AtendimentoGestorApiService, useValue: api },
        { provide: AtendimentoProprioService, useValue: proprio },
        { provide: NotificacaoService, useValue: notificacao },
        { provide: EspecialidadeApiService, useValue: { carregarEspecialidades: () => of([
          { id: 1, nome: 'Dermatologia', tipoProfissional: 'Médico', tipoProfissionalCodigo: 'MEDICO' },
          { id: 2, nome: 'Endodontia', tipoProfissional: 'Dentista', tipoProfissionalCodigo: 'DENTISTA' },
        ]) } },
      ],
    });
    fixture = TestBed.createComponent(AtendimentoGestoresComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('dono: lista os gestores com os botões de liberar e desligar', () => {
    montar(true);
    expect(component.gestores.length).toBe(2);
    expect(texto()).toContain('Liberar atendimento');
    expect(texto()).toContain('Editar dados clínicos');
    expect(texto()).toContain('Desligar');
  });

  it('gestor que não é dono: vê o aviso de cadeado e nenhum botão', () => {
    montar(false);
    expect(texto()).toContain('Só o responsável pela conta pode liberar');
    expect(texto()).not.toContain('Liberar atendimento');
  });

  it('formulário não tem mais o campo CPF', () => {
    montar();
    component.abrirFormulario(bianca);
    fixture.detectChanges();
    expect(component.formulario.get('cpf')).toBeNull();
    expect(texto()).not.toContain('CPF');
  });

  it('liberar: envia sem CPF, avisa que já vale e atualiza o estado do logado na hora', () => {
    montar();
    component.abrirFormulario(bianca);
    component.formulario.patchValue({ tipoProfissional: 'MEDICO', especialidade: 'Dermatologia', registroConselho: '1231231' });

    component.salvar();

    const [adminId, dados] = api.habilitar.calls.mostRecent().args;
    expect(adminId).toBe(1);
    expect(dados).toEqual({
      tipoProfissional: 'MEDICO', especialidade: 'Dermatologia', registroConselho: '1231231',
      tempoConsultaMinutos: 30, valorConsulta: null,
    });
    expect(proprio.recarregar).toHaveBeenCalled();
    const aviso = notificacao.fire.calls.mostRecent().args[0] as any;
    expect(aviso.text).not.toContain('sair e entrar');
    expect(component.editandoAdminId).toBeNull();
  });

  it('liberar sem CRM: não chama o back', () => {
    montar();
    component.abrirFormulario(bianca);
    component.formulario.patchValue({ registroConselho: '' });
    component.salvar();
    expect(api.habilitar).not.toHaveBeenCalled();
  });

  it('erro do back (ex.: plano cheio): mostra a mensagem e mantém o formulário aberto', () => {
    montar();
    api.habilitar.and.returnValue(throwError(() => ({ error: { message: 'Limite de profissionais do plano atingido' } })));
    component.abrirFormulario(bianca);
    component.formulario.patchValue({ registroConselho: '1' });
    component.salvar();
    expect(notificacao.showError).toHaveBeenCalled();
    expect(component.editandoAdminId).toBe(1);
    expect(proprio.recarregar).not.toHaveBeenCalled();
  });

  it('editar: abre com os dados clínicos atuais; rótulo e especialidades seguem o tipo', () => {
    montar();
    component.abrirFormulario(gustavo);
    expect(component.formulario.value.registroConselho).toBe('CRO-9');
    expect(component.rotuloConselho).toBe('CRO');
    expect(component.especialidadesDoTipo.map(e => e.nome)).toEqual(['Endodontia']);
    component.formulario.patchValue({ tipoProfissional: 'MEDICO' });
    expect(component.rotuloConselho).toBe('CRM');
  });

  it('trocar Médico para Dentista limpa a especialidade de médico (o back criaria uma errada)', () => {
    montar();
    component.abrirFormulario(bianca);
    component.formulario.patchValue({ tipoProfissional: 'MEDICO', especialidade: 'Dermatologia' });
    component.formulario.patchValue({ tipoProfissional: 'DENTISTA' });
    expect(component.formulario.value.especialidade).toBe('');
  });

  it('CRM só com espaços é inválido; o enviado vai sem espaços nas pontas', () => {
    montar();
    component.abrirFormulario(bianca);
    component.formulario.patchValue({ registroConselho: '   ' });
    component.salvar();
    expect(api.habilitar).not.toHaveBeenCalled();

    component.formulario.patchValue({ registroConselho: ' 123 ' });
    component.salvar();
    expect(api.habilitar.calls.mostRecent().args[1].registroConselho).toBe('123');
  });

  it('editar quem já atende: mensagem de dados atualizados, não de liberação', () => {
    montar();
    component.abrirFormulario(gustavo);
    component.salvar();
    expect((notificacao.fire.calls.mostRecent().args[0] as any).title).toBe('Dados clínicos atualizados');
  });

  it('desligar confirmado: chama o back e atualiza o estado do logado', async () => {
    montar();
    component.desligar(gustavo);
    await fixture.whenStable();
    expect(api.desabilitar).toHaveBeenCalledWith(2);
    expect(proprio.recarregar).toHaveBeenCalled();
  });

  it('desligar quem tem consultas marcadas: o aviso diz quantas e que não são canceladas', async () => {
    montar();
    component.desligar({ ...gustavo, consultasFuturas: 3 });
    const texto = (notificacao.fire.calls.mostRecent().args[0] as any).text as string;
    expect(texto).toContain('3 consultas marcadas');
    expect(texto).toContain('não são canceladas');
    expect(component.textoDesligar({ ...gustavo, consultasFuturas: 1 })).toContain('1 consulta marcada');
    expect(component.textoDesligar(gustavo)).not.toContain('marcada');
  });

  it('desligar cancelado: não chama o back', async () => {
    montar();
    notificacao.fire.and.returnValue(Promise.resolve({ isConfirmed: false } as any));
    component.desligar(gustavo);
    await fixture.whenStable();
    expect(api.desabilitar).not.toHaveBeenCalled();
  });
});
