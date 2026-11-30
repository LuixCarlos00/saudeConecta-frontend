import { fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { IALocalService } from 'src/app/features/atendimento/data-access/ia-local.service';
import { AVISO_RESUMO } from 'src/app/features/atendimento/models/resumo-clinico';
import { ATRASO_ANALISE_MS, ResumoClinicoComponent } from './resumo-clinico.component';

describe('ResumoClinicoComponent', () => {
  const historico: any[] = [{ tipoProntuario: 'MEDICO', consultaId: 1, dataFinalizado: '2026-11-03', queixaPrincipal: 'Dor' }];
  const resumoPronto = new IALocalService().analisarHistorico(historico);
  let componente: ResumoClinicoComponent;
  let pedidos: number;

  /** Faz o papel da aba: responde ao (gerar) entregando o resumo no @Input. */
  function abaQueResponde(resposta: () => any = () => resumoPronto): void {
    componente.gerar.subscribe(() => {
      pedidos++;
      componente.resumo = resposta();
    });
  }

  beforeEach(() => {
    componente = new ResumoClinicoComponent();
    componente.historico = historico;
    pedidos = 0;
  });

  afterEach(() => componente.ngOnDestroy());

  it('sem histórico, não está disponível e alternar não pede nada', fakeAsync(() => {
    abaQueResponde();
    componente.historico = [];
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    expect(componente.disponivel).toBeFalse();
    expect(componente.exibindo).toBeFalse();
    expect(pedidos).toBe(0);
  }));

  it('na primeira vez mostra "Analisando..." e só depois da pausa pede o resumo à aba', fakeAsync(() => {
    abaQueResponde();
    componente.alternar();
    expect(componente.gerando).toBeTrue();
    expect(componente.rotuloBotao).toBe('Analisando...');
    expect(pedidos).toBe(0);

    tick(ATRASO_ANALISE_MS);
    expect(pedidos).toBe(1);
    expect(componente.gerando).toBeFalse();
    expect(componente.resumo).toBe(resumoPronto);
    expect(componente.rotuloBotao).toBe('Ocultar resumo');
  }));

  it('fechar e abrir de novo reaproveita o resumo que a aba já entregou', fakeAsync(() => {
    abaQueResponde();
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    componente.alternar();
    expect(componente.exibindo).toBeFalse();
    expect(componente.rotuloBotao).toBe('Resumir com IA');
    componente.alternar();
    expect(componente.exibindo).toBeTrue();
    expect(pedidos).toBe(1);
  }));

  it('regerar pede de novo e volta para a visão geral', fakeAsync(() => {
    abaQueResponde();
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    componente.setAba('vitais');
    componente.regerar();
    tick(ATRASO_ANALISE_MS);
    expect(pedidos).toBe(2);
    expect(componente.abaAtiva).toBe('visao');
  }));

  it('cliques repetidos durante a análise não pedem duas vezes', fakeAsync(() => {
    abaQueResponde();
    componente.alternar();
    componente.regerar();
    tick(ATRASO_ANALISE_MS);
    expect(pedidos).toBe(1);
  }));

  it('descartar fecha o painel', fakeAsync(() => {
    abaQueResponde();
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    componente.descartar();
    expect(componente.exibindo).toBeFalse();
  }));

  it('descartar durante a análise cancela o pedido pendente', fakeAsync(() => {
    abaQueResponde();
    componente.alternar();
    componente.descartar();
    tick(ATRASO_ANALISE_MS);
    expect(pedidos).toBe(0);
    expect(componente.gerando).toBeFalse();
  }));

  it('se a aba não conseguir calcular, sai do "Analisando..." sem resumo', fakeAsync(() => {
    abaQueResponde(() => null);
    componente.alternar();
    tick(ATRASO_ANALISE_MS);
    expect(componente.gerando).toBeFalse();
    expect(componente.exibindo).toBeTrue();
    expect(componente.resumo).toBeNull();
  }));

  it('copiar leva o texto do resumo com o aviso', fakeAsync(() => {
    const escrever = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
    componente.resumo = resumoPronto;
    componente.copiarTexto();
    flushMicrotasks();
    expect(escrever).toHaveBeenCalledOnceWith(`${resumoPronto.textoResumo}\n\n${AVISO_RESUMO}`);
    expect(componente.copia).toBe('ok');
    tick(2500);
    expect(componente.copia).toBeNull();
  }));

  it('copiar sem permissão da área de transferência avisa o erro', fakeAsync(() => {
    spyOn(navigator.clipboard, 'writeText').and.callFake(() => Promise.reject(new Error('negado')));
    componente.resumo = resumoPronto;
    componente.copiarTexto();
    flushMicrotasks();
    expect(componente.copia).toBe('erro');
    tick(2500);
  }));

  it('copiar sem resumo não faz nada', () => {
    const escrever = spyOn(navigator.clipboard, 'writeText');
    componente.copiarTexto();
    expect(escrever).not.toHaveBeenCalled();
  });

  it('larguraBarra limita a 100% e aceita total zero', () => {
    expect(componente.larguraBarra(3, 4)).toBe('75%');
    expect(componente.larguraBarra(9, 4)).toBe('100%');
    expect(componente.larguraBarra(0, 0)).toBe('0%');
  });
});
