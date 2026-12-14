import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import {
  AtendimentoGestorApiService,
  GestorAtendimento,
} from 'src/app/core/data-access/atendimento-gestor-api.service';
import { AtendimentoProprioService } from 'src/app/core/auth/atendimento-proprio.service';
import { EspecialidadeApiService, EspecialidadeResponse } from 'src/app/core/data-access/especialidade-api.service';
import { NotificacaoService } from 'src/app/core/notificacao/notificacao.service';
import { extrairMensagemErro } from 'src/app/shared/utils/mensagem-erro-http';

/**
 * Aba "Atendimento" de Configurações: o dono da conta libera um gestor (inclusive ele mesmo)
 * para também atender como clínico, com o mesmo login. Os demais gestores só veem a própria
 * situação. Vale na hora para quem liberou (inclusive o próprio dono); um gestor que já estava
 * com o sistema aberto vê a mudança ao recarregar a página.
 */
@Component({
  selector: 'app-atendimento-gestores',
  templateUrl: './atendimento-gestores.component.html',
  styleUrls: ['./atendimento-gestores.component.css'],
})
export class AtendimentoGestoresComponent implements OnInit {

  gestores: GestorAtendimento[] = [];
  podeGerenciar = false;
  carregando = false;
  salvando = false;
  especialidades: EspecialidadeResponse[] = [];

  /** Gestor com o formulário aberto (null = nenhum). */
  editandoAdminId: number | null = null;
  formulario: FormGroup;

  constructor(
    private api: AtendimentoGestorApiService,
    private especialidadeApi: EspecialidadeApiService,
    private notificacao: NotificacaoService,
    private atendimentoProprio: AtendimentoProprioService,
    fb: FormBuilder,
  ) {
    this.formulario = fb.group({
      tipoProfissional: ['MEDICO', Validators.required],
      especialidade: [''],
      // Só espaços não vale (o back exige texto); sem isso o erro só apareceria no envio
      registroConselho: ['', [Validators.required, Validators.maxLength(20), Validators.pattern(/\S/)]],
      tempoConsultaMinutos: [30, [Validators.min(5), Validators.max(480)]],
      valorConsulta: [null, Validators.min(0)],
    });
  }

  ngOnInit(): void {
    // Trocar Médico ⇄ Dentista limpa a especialidade do outro tipo: o back criaria uma
    // especialidade com esse nome no tipo novo
    this.formulario.get('tipoProfissional')?.valueChanges.subscribe(() => {
      const atual = this.formulario.get('especialidade')?.value;
      if (atual && this.especialidades.length > 0 && !this.especialidadesDoTipo.some(e => e.nome === atual)) {
        this.formulario.get('especialidade')?.setValue('');
      }
    });
    this.carregar();
  }

  /** Especialidades do tipo escolhido (médico ou dentista). */
  get especialidadesDoTipo(): EspecialidadeResponse[] {
    const tipo = this.formulario.get('tipoProfissional')?.value;
    return this.especialidades.filter(e => !e.tipoProfissionalCodigo || e.tipoProfissionalCodigo === tipo);
  }

  /** Rótulo do registro no conselho conforme o tipo. */
  get rotuloConselho(): string {
    return this.formulario.get('tipoProfissional')?.value === 'DENTISTA' ? 'CRO' : 'CRM';
  }

  carregar(): void {
    this.carregando = true;
    this.api.listar().subscribe({
      next: r => {
        this.gestores = r.gestores;
        this.podeGerenciar = r.podeGerenciar;
        this.carregando = false;
      },
      error: erro => {
        this.carregando = false;
        this.notificacao.showError(extrairMensagemErro(erro) ?? 'Não foi possível carregar os gestores.');
      },
    });
  }

  /**
   * Abre o formulário do gestor, já preenchido quando ele atende.
   *
   * @param gestor gestor escolhido
   */
  abrirFormulario(gestor: GestorAtendimento): void {
    this.editandoAdminId = gestor.adminId;
    this.formulario.reset({
      tipoProfissional: gestor.tipoProfissional ?? 'MEDICO',
      especialidade: gestor.especialidade ?? '',
      registroConselho: gestor.registroConselho ?? '',
      tempoConsultaMinutos: gestor.tempoConsultaMinutos ?? 30,
      valorConsulta: gestor.valorConsulta,
    });
    if (this.especialidades.length === 0) {
      this.especialidadeApi.carregarEspecialidades().subscribe({
        next: lista => this.especialidades = lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
        error: () => this.especialidades = [],
      });
    }
  }

  cancelar(): void {
    this.editandoAdminId = null;
  }

  salvar(): void {
    if (this.editandoAdminId == null || this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    const v = this.formulario.value;
    const jaAtendia = this.gestores.some(g => g.adminId === this.editandoAdminId && g.atende);
    this.salvando = true;
    this.api.habilitar(this.editandoAdminId, {
      tipoProfissional: v.tipoProfissional,
      especialidade: v.especialidade || null,
      registroConselho: String(v.registroConselho).trim(),
      tempoConsultaMinutos: v.tempoConsultaMinutos || null,
      valorConsulta: v.valorConsulta ?? null,
    }).subscribe({
      next: () => {
        this.salvando = false;
        this.editandoAdminId = null;
        this.notificacao.fire(jaAtendia
          ? { icon: 'success', title: 'Dados clínicos atualizados', text: 'As alterações já valem para as próximas consultas.' }
          : { icon: 'success', title: 'Atendimento liberado', text: 'A agenda própria e o botão "Iniciar" nas consultas já estão disponíveis.' });
        this.atendimentoProprio.recarregar();
        this.carregar();
      },
      error: erro => {
        this.salvando = false;
        this.notificacao.showError(extrairMensagemErro(erro) ?? 'Não foi possível liberar o atendimento.');
      },
    });
  }

  /**
   * Desliga o atendimento após confirmação. As consultas já feitas continuam no histórico.
   *
   * @param gestor gestor que deixa de atender
   */
  desligar(gestor: GestorAtendimento): void {
    this.notificacao.fire({
      icon: 'warning',
      title: `Desligar o atendimento de ${gestor.nome}?`,
      text: this.textoDesligar(gestor),
      showCancelButton: true,
      confirmButtonText: 'Desligar',
      cancelButtonText: 'Cancelar',
    }).then(resultado => {
      if (!resultado.isConfirmed) {
        return;
      }
      this.api.desabilitar(gestor.adminId).subscribe({
        next: () => {
          this.notificacao.showSuccessToast('Atendimento desligado');
          this.atendimentoProprio.recarregar();
          this.carregar();
        },
        error: erro => this.notificacao.showError(extrairMensagemErro(erro) ?? 'Não foi possível desligar o atendimento.'),
      });
    });
  }

  /**
   * Texto do aviso de desligar. Com consultas marcadas, avisa que elas não são canceladas:
   * continuam no nome dele até alguém remarcar para outro profissional ou cancelar.
   *
   * @param gestor gestor que vai ter o atendimento desligado
   * @returns texto do aviso
   */
  textoDesligar(gestor: GestorAtendimento): string {
    const base = 'Ele sai da lista de profissionais para marcar consulta. Consultas e prontuários já feitos continuam.';
    const n = gestor.consultasFuturas ?? 0;
    if (n <= 0) {
      return base;
    }
    const consultas = n === 1 ? '1 consulta marcada' : `${n} consultas marcadas`;
    return `${gestor.nome} tem ${consultas} daqui para frente. Elas não são canceladas: continuam no nome dele `
      + 'até você remarcar para outro profissional ou cancelar. ' + base;
  }

  campoInvalido(nome: string): boolean {
    const c = this.formulario.get(nome);
    return !!c && c.invalid && c.touched;
  }
}
