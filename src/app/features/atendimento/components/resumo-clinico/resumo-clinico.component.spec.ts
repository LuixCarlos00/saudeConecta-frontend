import { fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { AVISO_RESUMO, IALocalService } from 'src/app/features/atendimento/data-access/ia-local.service';
import { ATRASO_ANALISE_MS, ResumoClinicoComponent } from './resumo-clinico.component';

describe('ResumoClinicoComponent', () => {
  const historico: any[] = [{ tipoProntuario: 'MEDICO', consultaId: 1, dataFinalizado: '2026-11-03', queixaPrincipal: 'Dor' }];
  let ia: IALocalService;
  let componente: ResumoClinicoComponent;

  beforeEach(() => {
    ia = new IALocalService();
    componente = new ResumoClinicoComponent(ia);
    componente.historico = historico;
    componente.tipo = 'dentista';
  });

  afterEach(() => componente.ngOnDestroy());

  it('sem histórico, o resumo não está disponível e alternar não faz nada', () => {
    componente.historico = [];
    componente.alternar();
    expect(componente.disponivel).toBeFalse();
    expect(componente.exibindo).toBeFalse();
    expect(componente.gerando).toBeFalse();
  });

  it('na primeira vez mostra "Analisando..." e depois o resumo do tipo pedido', fakeAsync(() => {
    spyOn(ia, 'analisarHistorico').and.callThrough();
    componente.alternar();
    expect(componente.gerando).toBeTrue();
    expect(componente.rotuloBotao).toBe('Analisando...');

    tick(ATRASO_ANALISE_MS);
    expect(ia.analisarHistorico).toHaveBeenCalledOnceWith(historico, 'dentista');
    expect(componente.resumo?.totalConsultas).toBe(1);
    expect(componente.rotuloBotao).toBe('Ocultar resumo');
  }));

  it('fechar e abrir de novo reaproveita o resumo já gerado', fakeAsync(() => {
    spyOn(ia, 'analisarHistorico').and.callThrough();
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    componente.alternar();
    expect(componente.exibindo).toBeFalse();
    expect(componente.rotuloBotao).toBe('Resumir com IA');
    componente.alternar();
    expect(componente.exibindo).toBeTrue();
    expect(ia.analisarHistorico).toHaveBeenCalledTimes(1);
  }));

  it('regerar calcula de novo e volta para a visão geral', fakeAsync(() => {
    spyOn(ia, 'analisarHistorico').and.callThrough();
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    componente.setAba('vitais');
    componente.regerar();
    tick(ATRASO_ANALISE_MS);
    expect(ia.analisarHistorico).toHaveBeenCalledTimes(2);
    expect(componente.abaAtiva).toBe('visao');
  }));

  it('descartar apaga o resumo e fecha o painel', fakeAsync(() => {
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    componente.descartar();
    expect(componente.resumo).toBeNull();
    expect(componente.exibindo).toBeFalse();
  }));

  it('descartar durante a análise cancela o cálculo pendente', fakeAsync(() => {
    spyOn(ia, 'analisarHistorico').and.callThrough();
    componente.alternar();
    componente.descartar();
    tick(ATRASO_ANALISE_MS);
    expect(ia.analisarHistorico).not.toHaveBeenCalled();
    expect(componente.gerando).toBeFalse();
  }));

  it('falha no cálculo não deixa a tela presa em "Analisando..."', fakeAsync(() => {
    spyOn(ia, 'analisarHistorico').and.throwError('quebrou');
    spyOn(console, 'error');
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    expect(componente.gerando).toBeFalse();
    expect(componente.resumo).toBeNull();
  }));

  it('copiar leva o texto do resumo com o aviso', fakeAsync(() => {
    const escrever = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    componente.copiarTexto();
    flushMicrotasks();
    expect(escrever).toHaveBeenCalledOnceWith(`${componente.resumo!.textoResumo}\n\n${AVISO_RESUMO}`);
    expect(componente.copia).toBe('ok');
    tick(2500);
    expect(componente.copia).toBeNull();
  }));

  it('copiar sem permissão da área de transferência avisa o erro', fakeAsync(() => {
    spyOn(navigator.clipboard, 'writeText').and.callFake(() => Promise.reject(new Error('negado')));
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    componente.copiarTexto();
    flushMicrotasks();
    expect(componente.copia).toBe('erro');
    tick(2500);
  }));

  it('larguraBarra limita a 100% e aceita total zero', () => {
    expect(componente.larguraBarra(3, 4)).toBe('75%');
    expect(componente.larguraBarra(9, 4)).toBe('100%');
    expect(componente.larguraBarra(0, 0)).toBe('0%');
  });
});
