import { Component, input, output } from '@angular/core';

/**
 * Vazio ou falha. Sempre diz o que aconteceu e o que dá para fazer; a ação vai no
 * conteúdo projetado ou, para "tentar de novo", na saída (retry).
 */
@Component({
  selector: 'app-notice',
  host: { '[attr.role]': 'retryable() ? "alert" : null' },
  template: `
    <h2 class="text-xl">{{ heading() }}</h2>
    @if (text()) {
      <p class="mt-2 max-w-prose text-soft">{{ text() }}</p>
    }
    <div class="mt-5 flex flex-wrap gap-3 empty:hidden">
      @if (retryable()) {
        <button type="button" class="btn btn-action" (click)="retry.emit()">Tentar de novo</button>
      }
      <ng-content />
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding: 2.5rem 0;
    }
  `,
})
export class Notice {
  readonly heading = input.required<string>();
  readonly text = input('');
  readonly retryable = input(false);
  readonly retry = output<void>();
}
