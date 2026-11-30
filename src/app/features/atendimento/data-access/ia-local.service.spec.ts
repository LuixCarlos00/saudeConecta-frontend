import { IALocalService } from './ia-local.service';

/** Registro médico mínimo do histórico; cada teste sobrescreve só o que importa. */
function medico(campos: Record<string, any> = {}): any {
  return { tipoProntuario: 'MEDICO', consultaId: 1, profissionalNome: 'Dra. Teste', ...campos };
}

function dentista(campos: Record<string, any> = {}): any {
  return { tipoProntuario: 'DENTISTA', consultaId: 2, profissionalNome: 'Dr. Dente', ...campos };
}

/** Data "aaaa-mm-dd" de N dias atrás, no fuso local (formato que a API devolve). */
function diasAtras(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('IALocalService', () => {
  let service: IALocalService;

  beforeEach(() => (service = new IALocalService()));

  describe('histórico vazio', () => {
    it('devolve resumo zerado para lista vazia, null ou undefined', () => {
      for (const vazio of [[], null, undefined]) {
        const r = service.analisarHistorico(vazio as any);
        expect(r.totalConsultas).toBe(0);
        expect(r.periodo).toBeNull();
        expect(r.vitais).toBeNull();
        expect(r.textoResumo).toBe('Nenhuma consulta registrada.');
      }
    });
  });

  describe('datas', () => {
    it('lê "aaaa-mm-dd" no fuso local, sem perder um dia', () => {
      const r = service.analisarHistorico([medico({ dataFinalizado: '2026-11-03' }), medico({ dataFinalizado: '2026-10-05' })]);
      expect(r.periodo).toEqual({ primeira: '05/10/2026', ultima: '03/11/2026', dias: 29, meses: 0 });
      expect(r.intervaloDias).toBe(29);
    });

    it('usa dataFinalizadoDentista nos registros do dentista', () => {
      const r = service.analisarHistorico([dentista({ dataFinalizadoDentista: '2026-11-02' })], 'dentista');
      expect(r.periodo?.ultima).toBe('02/11/2026');
      expect(r.timeline[0].data).toBe('02/11/2026');
    });

    it('cai para dataHora quando não há data de finalização', () => {
      const r = service.analisarHistorico([medico({ dataHora: '2026-09-10T14:30:00' })]);
      expect(r.periodo?.ultima).toBe('10/09/2026');
    });

    it('registro sem data nenhuma não quebra: período e intervalo ficam vazios', () => {
      const r = service.analisarHistorico([medico({ queixaPrincipal: 'Tosse' })]);
      expect(r.periodo).toBeNull();
      expect(r.intervaloDias).toBeNull();
      expect(r.timeline[0].data).toBe('—');
    });

    it('a linha do tempo começa pela consulta mais recente, qualquer que seja a ordem recebida', () => {
      const r = service.analisarHistorico([
        medico({ dataFinalizado: '2026-01-10', queixaPrincipal: 'Antiga' }),
        medico({ dataFinalizado: '2026-03-10', queixaPrincipal: 'Recente' }),
        medico({ dataFinalizado: '2026-02-10', queixaPrincipal: 'Meio' }),
      ]);
      expect(r.timeline.map(t => t.resumo)).toEqual(['Recente', 'Meio', 'Antiga']);
    });

    it('a linha do tempo mostra no máximo 10 consultas', () => {
      const lista = Array.from({ length: 14 }, (_, i) => medico({ dataFinalizado: diasAtras(i + 1) }));
      expect(service.analisarHistorico(lista).timeline.length).toBe(10);
    });
  });

  describe('condições crônicas', () => {
    it('reconhece o termo com ou sem acento e conta uma vez por consulta', () => {
      const r = service.analisarHistorico([
        medico({ anamnese: 'Paciente com Hipertensão. Hipertensão controlada.' }),
        medico({ diagnostico: 'hipertensao arterial' }),
      ]);
      expect(r.condicoesCronicas).toEqual([{ nome: 'Hipertensão', frequencia: 2, urgente: true }]);
    });

    it('ignora o termo negado ("nega diabetes", "sem asma")', () => {
      const r = service.analisarHistorico([medico({ anamnese: 'Nega diabetes. Sem asma na infância.' })]);
      expect(r.condicoesCronicas).toEqual([]);
    });

    it('a negação vale só dentro da mesma frase', () => {
      const r = service.analisarHistorico([medico({ anamnese: 'Nega alergias. Diabetes tipo 2 em uso de metformina.' })]);
      expect(r.condicoesCronicas.map(c => c.nome)).toEqual(['Diabetes']);
    });

    it('casa palavra inteira: "plasma" não é asma', () => {
      const r = service.analisarHistorico([medico({ observacao: 'Coleta de plasma realizada.' })]);
      expect(r.condicoesCronicas).toEqual([]);
    });

    it('reconhece a condição pelo código CID mesmo sem citar o nome', () => {
      const r = service.analisarHistorico([medico({ cidTexto: 'E11.9 - Diabetes mellitus não-insulino-dependente' })]);
      expect(r.condicoesCronicas.map(c => c.nome)).toEqual(['Diabetes']);
    });

    it('condições urgentes vêm antes das demais', () => {
      const r = service.analisarHistorico([
        medico({ anamnese: 'Rinite alérgica.' }), medico({ anamnese: 'Rinite.' }), medico({ anamnese: 'Hipertensa.' }),
      ]);
      expect(r.condicoesCronicas.map(c => c.nome)).toEqual(['Hipertensão', 'Rinite']);
    });
  });

  describe('diagnósticos', () => {
    it('agrupa pelo código CID e conta as consultas', () => {
      const r = service.analisarHistorico([
        medico({ cidTexto: 'M54.5 - Dor lombar baixa' }),
        medico({ cidTexto: 'M54.5 - Dor lombar baixa' }),
        medico({ cidTexto: 'J06.9 - Infecção aguda das vias aéreas superiores' }),
      ]);
      expect(r.diagnosticos[0]).toEqual({ codigo: 'M54.5', nome: 'Dor lombar baixa', frequencia: 2 });
      expect(r.diagnosticos.length).toBe(2);
    });

    it('sem CID, usa o texto do diagnóstico', () => {
      const r = service.analisarHistorico([medico({ diagnostico: 'Lombalgia mecânica aguda.' })]);
      expect(r.diagnosticos).toEqual([{ codigo: '', nome: 'Lombalgia mecânica aguda', frequencia: 1 }]);
    });
  });

  describe('medicamentos', () => {
    it('extrai "nome + dose" mesmo fora da lista de nomes conhecidos', () => {
      const r = service.analisarHistorico([
        medico({ prescricao: 'Pregabalina 75 mg - 1 cápsula à noite\nVitamina D 50000 UI - 1x por semana' }),
      ]);
      expect(r.medicamentos.map(m => m.nome)).toEqual(['Pregabalina', 'Vitamina d']);
    });

    it('conta cada medicamento uma vez por consulta e ordena pelo mais prescrito', () => {
      const r = service.analisarHistorico([
        medico({ prescricao: 'Losartana 50 mg 1x ao dia' }),
        medico({ prescricao: 'Losartana 50mg; Dipirona 500 mg se dor' }),
      ]);
      expect(r.medicamentos).toEqual([{ nome: 'Losartana', frequencia: 2 }, { nome: 'Dipirona', frequencia: 1 }]);
    });

    it('reconhece nome conhecido sem dose', () => {
      const r = service.analisarHistorico([medico({ prescricao: 'Manter omeprazol em jejum.' })]);
      expect(r.medicamentos.map(m => m.nome)).toEqual(['Omeprazol']);
    });

    it('prescrição vazia não gera medicamento', () => {
      expect(service.analisarHistorico([medico({ prescricao: '  ' })]).medicamentos).toEqual([]);
    });
  });

  describe('sinais vitais', () => {
    it('pega a última aferição de cada sinal, mesmo de consultas diferentes', () => {
      const r = service.analisarHistorico([
        medico({ dataFinalizado: '2026-10-01', pressao: '120/80', peso: '70', altura: '1.75' }),
        medico({ dataFinalizado: '2026-10-20', pressao: '130/85' }),
      ]);
      expect(r.vitais?.pressao).toBe('130/85');
      expect(r.vitais?.peso).toBe('70');
      expect(r.vitais?.imc).toEqual({ valor: 22.9, classificacao: 'adequado' });
      expect(r.vitais?.data).toBe('20/10/2026');
    });

    it('marca PA a partir de 140/90 (inclusive) e conta as aferições elevadas', () => {
      const r = service.analisarHistorico([
        medico({ dataFinalizado: '2026-10-01', pressao: '144/65' }),
        medico({ dataFinalizado: '2026-10-02', pressao: '120/80' }),
        medico({ dataFinalizado: '2026-10-03', pressao: '140x90' }),
      ]);
      expect(r.vitaisAnormais).toContain('pressao');
      expect(r.vitaisDescricoes).toContain('PA elevada: 140x90 mmHg');
      expect(r.evolucao.pressaoElevada).toEqual({ elevadas: 2, total: 3 });
    });

    it('marca febre, saturação baixa, taquicardia e obesidade', () => {
      const r = service.analisarHistorico([
        medico({ temperatura: '38,2', saturacao: '92', pulso: '110', peso: '100', altura: '170' }),
      ]);
      expect(r.vitaisAnormais).toEqual(['temperatura', 'saturacao', 'pulso', 'imc']);
    });

    it('valores normais não viram alerta', () => {
      const r = service.analisarHistorico([medico({ pressao: '118/76', temperatura: '36.5', saturacao: '98', pulso: '72' })]);
      expect(r.vitaisAnormais).toEqual([]);
    });

    it('sem nenhum sinal vital, vitais é null', () => {
      expect(service.analisarHistorico([medico({ queixaPrincipal: 'Dor' })]).vitais).toBeNull();
    });

    it('calcula a variação de peso entre a primeira e a última aferição', () => {
      const r = service.analisarHistorico([
        medico({ dataFinalizado: '2026-01-01', peso: '80' }),
        medico({ dataFinalizado: '2026-06-01', peso: '72' }),
      ]);
      expect(r.evolucao.peso).toEqual({ inicial: 80, final: 72, variacaoPercentual: -10 });
      expect(r.recomendacoes.some(rec => rec.titulo === 'Variação de peso')).toBeTrue();
    });
  });

  describe('imc', () => {
    it('aceita altura em metros ou centímetros e vírgula decimal', () => {
      expect(service.imc('72,5', '1,70')).toEqual({ valor: 25.1, classificacao: 'sobrepeso' });
      expect(service.imc('72.5', '170')).toEqual({ valor: 25.1, classificacao: 'sobrepeso' });
    });

    it('devolve null para dado ausente ou valor implausível', () => {
      expect(service.imc('', '1.70')).toBeNull();
      expect(service.imc('70', '')).toBeNull();
      expect(service.imc('70', '0.3')).toBeNull();
      expect(service.imc('900', '1.70')).toBeNull();
    });
  });

  describe('alertas e gravidade', () => {
    it('sintoma de alerta afirmado entra; negado não', () => {
      const r = service.analisarHistorico([medico({ queixaPrincipal: 'Dor no peito ao esforço. Nega falta de ar.' })]);
      expect(r.alertasClinicos).toEqual(['Dor no peito']);
      expect(r.recomendacoes[0].prioridade).toBe('alta');
    });

    it('paciente sem achados tem gravidade baixa e a recomendação de manter acompanhamento', () => {
      const r = service.analisarHistorico([medico({ dataFinalizado: diasAtras(10), queixaPrincipal: 'Check-up', pressao: '115/75' })]);
      expect(r.gravidadeGeral).toBe('baixa');
      expect(r.recomendacoes).toEqual([
        { titulo: 'Nenhum alerta identificado', descricao: 'Manter o acompanhamento regular.', prioridade: 'baixa' },
      ]);
    });

    it('várias condições urgentes e vitais alterados levam a gravidade alta', () => {
      const r = service.analisarHistorico([
        medico({ anamnese: 'Hipertenso e diabético.', pressao: '160/100', saturacao: '91' }),
      ]);
      expect(r.gravidadeGeral).toBe('alta');
    });
  });

  describe('frequência', () => {
    it('é crescente quando os últimos 6 meses têm mais de uma consulta a mais que os 6 anteriores', () => {
      const r = service.analisarHistorico([diasAtras(10), diasAtras(40), diasAtras(70), diasAtras(200)].map(d => medico({ dataFinalizado: d })));
      expect(r.frequencia).toEqual(jasmine.objectContaining({ recente: 3, anterior: 1, tendencia: 'crescente' }));
    });

    it('é estável com a mesma quantidade nos dois períodos', () => {
      const r = service.analisarHistorico([diasAtras(10), diasAtras(200)].map(d => medico({ dataFinalizado: d })));
      expect(r.frequencia.tendencia).toBe('estavel');
    });
  });

  describe('odontologia', () => {
    const consultaDente = (data: string, extra: Record<string, any> = {}) => dentista({
      dataFinalizadoDentista: data,
      tussTexto: '85100196 - Restauração em resina fotopolimerizável 2 faces',
      higieneBucal: 'Regular',
      condicaoGengival: 'Normal',
      habitosNocivos: 'Bruxismo',
      ...extra,
    });

    it('resume procedimentos, último odontograma, higiene e hábitos', () => {
      const r = service.analisarHistorico([
        consultaDente('2026-10-01', { dentes: [{ codigo: 1, numeroFdi: 11, status: 'cariado' }] }),
        consultaDente('2026-11-02', {
          higieneBucal: 'Deficiente',
          dentes: [
            { codigo: 2, numeroFdi: 26, status: 'obturado', observacao: 'Amálgama' },
            { codigo: 3, numeroFdi: 16, status: 'cariado' },
            { codigo: 4, numeroFdi: 21, status: 'Hígido' },
            { codigo: 5, numeroFdi: 36, status: 'Tratamento' },
            { codigo: 6, numeroFdi: 46, status: 'Implante' },
          ],
        }),
      ], 'dentista');

      expect(r.odonto).toEqual({
        consultas: 2,
        procedimentos: [{ nome: 'Restauração em resina fotopolimerizável 2 faces', frequencia: 2 }],
        dentesAtencao: [
          { numeroFdi: 16, status: 'cariado', observacao: '' },
          { numeroFdi: 36, status: 'Tratamento', observacao: '' },
        ],
        higieneBucal: 'Deficiente',
        condicaoGengival: 'Normal',
        habitosNocivos: ['Bruxismo'],
      });
      const titulos = r.recomendacoes.map(rec => rec.titulo);
      expect(titulos).toContain('Dentes que pedem atenção');
      expect(titulos).toContain('Higiene bucal deficiente');
      expect(r.textoResumo).toContain('o dente 16 está cariado');
    });

    it('histórico só médico não tem seção odontológica', () => {
      expect(service.analisarHistorico([medico({ dataFinalizado: '2026-10-01' })]).odonto).toBeNull();
    });

    it('no resumo pedido pelo médico, as recomendações odontológicas não aparecem', () => {
      const r = service.analisarHistorico([consultaDente('2026-10-01', { higieneBucal: 'Deficiente' })], 'medico');
      expect(r.recomendacoes.map(rec => rec.titulo)).not.toContain('Higiene bucal deficiente');
    });
  });

  describe('texto do resumo', () => {
    const lombalgia = () => [
      medico({
        dataFinalizado: '2026-10-05', profissionalEspecialidade: 'Ortopedia', cidTexto: 'M54.5 - Dor lombar baixa',
        prescricao: 'Ciclobenzaprina 5 mg à noite', pressao: '144/65', peso: '80', altura: '1.70',
      }),
      medico({
        dataFinalizado: '2026-11-03', profissionalEspecialidade: 'Ortopedia', cidTexto: 'M54.5 - Dor lombar baixa',
        prescricao: 'Ciclobenzaprina 5 mg à noite', pressao: '134/77', peso: '81', altura: '1.70',
        queixaPrincipal: 'Retorno: dor lombar.', diagnostico: 'Lombalgia mecânica aguda.',
        orientacoes: 'Fisioterapia 10 sessões.', solicitacaoExameTexto: 'Radiografia de coluna lombossacra.',
      }),
    ];

    it('tem no mínimo 800 caracteres e as seções na ordem de leitura', () => {
      const r = service.analisarHistorico(lombalgia());
      expect(r.textoResumo.length).toBeGreaterThanOrEqual(800);
      expect(r.secoesTexto.map(sec => sec.titulo))
        .toEqual(['Panorama', 'Quadro clínico', 'Tratamento', 'Sinais vitais', 'Última consulta', 'Pontos de atenção']);
      expect(r.textoResumo).toBe(r.secoesTexto.map(sec => `${sec.titulo}: ${sec.texto}`).join('\n\n'));
    });

    it('mesmo uma consulta quase vazia gera um texto de no mínimo 800 caracteres', () => {
      const r = service.analisarHistorico([medico({ dataFinalizado: '2026-11-03' })]);
      expect(r.textoResumo.length).toBeGreaterThanOrEqual(800);
      expect(r.textoResumo).toContain('ainda não há histórico suficiente');
      expect(r.textoResumo).toContain('Não há sinais vitais registrados');
    });

    it('explica o que encontrou: período, diagnóstico recorrente, tratamento, vitais e última consulta', () => {
      const texto = service.analisarHistorico(lombalgia()).textoResumo;
      expect(texto).toContain('O paciente tem 2 consultas registradas, de 05/10/2026 a 03/11/2026, o que dá 29 dias de acompanhamento');
      expect(texto).toContain('Todas as consultas foram feitas com Dra. Teste (Ortopedia).');
      expect(texto).toContain('O diagnóstico mais frequente é M54.5 Dor lombar baixa, registrado em 2 de 2 consultas, o que indica um quadro recorrente');
      expect(texto).toContain('O medicamento mais prescrito é Ciclobenzaprina, presente em 2 prescrições.');
      expect(texto).toContain('Orientações da última consulta: "Fisioterapia 10 sessões".');
      expect(texto).toContain('Exames pedidos na última consulta: "Radiografia de coluna lombossacra".');
      expect(texto).toContain('a pressão ficou em 140/90 ou mais em 1 de 2 aferições');
      expect(texto).toContain('IMC estimado é 28');
      expect(texto).toContain('Fora da faixa esperada: sobrepeso (IMC 28)');
      expect(texto).toContain('a queixa principal foi "Retorno: dor lombar" e o diagnóstico registrado foi "Lombalgia mecânica aguda"');
    });

    it('a seção de saúde bucal entra no resumo do dentista', () => {
      const r = service.analisarHistorico([dentista({
        dataFinalizadoDentista: '2026-11-02', higieneBucal: 'Deficiente', dentes: [{ codigo: 1, numeroFdi: 16, status: 'cariado' }],
      })], 'dentista');
      const bucal = r.secoesTexto.find(sec => sec.titulo === 'Saúde bucal');
      expect(bucal?.texto).toContain('o dente 16 está cariado');
      expect(bucal?.texto).toContain('a higiene bucal foi considerada deficiente');
    });

    it('termina com o nível de atenção e os pontos numerados', () => {
      const r = service.analisarHistorico([medico({ dataFinalizado: '2026-11-03', queixaPrincipal: 'Dor no peito.' })]);
      const pontos = r.secoesTexto[r.secoesTexto.length - 1].texto;
      expect(pontos).toMatch(/^O nível geral de atenção é (baixo|moderado|alto)/);
      expect(pontos).toContain('(1) Sintomas de alerta no histórico — Dor no peito');
      expect(pontos).toContain('por causa de: sintomas de alerta no histórico');
      expect(pontos).not.toContain('condição crônica');
    });
  });
});
