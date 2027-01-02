import { Component, Service, inject, signal } from '@angular/core';
import { toAppError } from '../core/errors';

interface Toast {
  id: number;
  text: string;
  tone: 'ok' | 'error';
}

/** Avisos curtos que somem sozinhos, para confirmar uma ação ou contar que ela falhou. */
@Service()
export class Toasts {
  private nextId = 0;
  private readonly list = signal<Toast[]>([]);

  readonly items = this.list.asReadonly();

  ok(text: string): void {
    this.push(text, 'ok');
  }

  /** Aceita o erro cru de um catch e mostra a mensagem certa. */
  error(error: unknown): void {
    this.push(toAppError(error).message, 'error');
  }

  dismiss(id: number): void {
    this.list.update((items) => items.filter((item) => item.id !== id));
  }

  private push(text: string, tone: Toast['tone']): void {
    const id = this.nextId++;
    // No máximo três na tela: o mais antigo sai.
    this.list.update((items) => [...items.slice(-2), { id, text, tone }]);
    setTimeout(() => this.dismiss(id), tone === 'error' ? 7000 : 4000);
  }
}

@Component({
  selector: 'app-toast-outlet',
  template: `
    <div class="stack" role="status" aria-live="polite">
      @for (toast of toasts.items(); track toast.id) {
        <button
          type="button"
          class="toast"
          [class.error]="toast.tone === 'error'"
          (click)="toasts.dismiss(toast.id)"
        >
          {{ toast.text }}
          <span class="sr-only">(fechar aviso)</span>
        </button>
      }
    </div>
  `,
  styles: `
    .stack {
      position: fixed;
      z-index: 1100;
      bottom: calc(max(1.25rem, env(safe-area-inset-bottom)) + var(--toast-lift, 0rem));
      right: 1.25rem;
      display: grid;
      justify-items: end;
      gap: 0.5rem;
      max-width: calc(100vw - 2.5rem);
      pointer-events: none;
    }
    .toast {
      pointer-events: auto;
      max-width: 26rem;
      padding: 0.75rem 1.125rem;
      border-radius: 1.4rem;
      background: var(--ink);
      color: var(--page);
      font-size: var(--text-sm);
      font-weight: 600;
      text-align: left;
      animation: rise 240ms var(--ease-orbit);
    }
    .toast.error {
      background: #b3243f;
      color: #fff;
    }
    @keyframes rise {
      from {
        opacity: 0;
        translate: 0 0.75rem;
      }
    }
  `,
})
export class ToastOutlet {
  protected readonly toasts = inject(Toasts);
}
