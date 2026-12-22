import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { Community } from '../../core/models';
import { Session } from '../../core/session';
import { Toasts } from '../../shared/toasts';
import { Communities } from './communities';

/**
 * Participar ou sair. O contorno repete a marca: aberto enquanto é um convite, fechado
 * quando a pessoa já está dentro.
 */
@Component({
  selector: 'app-join-button',
  template: `
    <button
      type="button"
      class="btn"
      [class.inside]="role()"
      [disabled]="busy() || role() === 'owner'"
      [attr.aria-label]="label() + ' ' + community().name"
      (click)="toggle()"
    >
      {{ label() }}
    </button>
  `,
  styles: `
    button {
      position: relative;
      isolation: isolate;
    }
    button:disabled {
      opacity: 1;
    }
    /* A abertura é um recorte cônico na borda; --gap anima até fechar. */
    button::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: -1;
      border: 2px solid var(--violet);
      border-radius: inherit;
      --gap: 26deg;
      mask: conic-gradient(from 72deg, transparent var(--gap), #000 calc(var(--gap) + 1deg));
      transition: --gap 420ms var(--ease-orbit);
    }
    button:hover:not(:disabled)::before {
      --gap: 14deg;
    }
    .inside {
      color: var(--soft);
    }
    .inside::before {
      --gap: -1deg;
      border-color: var(--line);
    }
  `,
})
export class JoinButton {
  private readonly communities = inject(Communities);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  readonly community = input.required<Pick<Community, 'id' | 'name'>>();
  /** +1 ou -1 participante, para a página ajustar a contagem que está mostrando. */
  readonly changed = output<1 | -1>();

  protected readonly busy = signal(false);
  protected readonly role = computed(() => this.communities.roleIn(this.community().id));
  protected readonly label = computed(() => {
    switch (this.role()) {
      case null:
        return 'Participar';
      case 'owner':
        return 'Você é responsável';
      default:
        return 'Sair';
    }
  });

  protected async toggle(): Promise<void> {
    if (!this.session.isSignedIn()) {
      await this.router.navigate(['/entrar'], { queryParams: { voltar: this.router.url } });
      return;
    }
    const isInside = this.role() !== null;
    const { id, name } = this.community();
    this.busy.set(true);
    try {
      await (isInside ? this.communities.leave(id) : this.communities.join(id));
      this.changed.emit(isInside ? -1 : 1);
      this.toasts.ok(isInside ? `Você saiu de ${name}.` : `Você entrou em ${name}.`);
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.busy.set(false);
    }
  }
}
