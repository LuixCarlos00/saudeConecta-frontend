import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { environment } from 'src/environments/environment';
import { AtendimentoGestorApiService } from './atendimento-gestor-api.service';

describe('AtendimentoGestorApiService', () => {
  let service: AtendimentoGestorApiService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/administrador/atendimento`;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(AtendimentoGestorApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('listar: GET na raiz', () => {
    service.listar().subscribe();
    expect(http.expectOne(base).request.method).toBe('GET');
  });

  it('meu: GET /meu', () => {
    service.meu().subscribe(r => expect(r.atende).toBeTrue());
    const req = http.expectOne(`${base}/meu`);
    expect(req.request.method).toBe('GET');
    req.flush({ atende: true, profissionalId: 7, tipoProfissional: 'MEDICO' });
  });

  it('habilitar: PUT /{adminId} com os dados clínicos', () => {
    const dados = { tipoProfissional: 'MEDICO', registroConselho: '123' };
    service.habilitar(5, dados).subscribe();
    const req = http.expectOne(`${base}/5`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(dados);
  });

  it('desabilitar: DELETE /{adminId}', () => {
    service.desabilitar(5).subscribe();
    expect(http.expectOne(`${base}/5`).request.method).toBe('DELETE');
  });
});
