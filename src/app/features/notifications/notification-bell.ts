import { Component, DOCUMENT, DestroyRef, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideBell } from '@lucide/angular';
import { filter, fromEvent, interval, merge } from 'rxjs';
import { Notifications } from './notifications';

const CHECK_EVERY = 60_000;

/** O sininho do topo. Só existe na tela para quem entrou na conta. */
@Component({
  selector: 'app-notification-bell',
  imports: [RouterLink, LucideBell],
  template: `
    <a routerLink="/notificacoes" class="btn btn-bare btn-round" [attr.aria-label]="label()">
      <svg lucideBell aria-hidden="true"></svg>
      @if (unread() > 0) {
        <span class="count" aria-hidden="true">{{ unread() > 9 ? '9+' : unread() }}</span>
      }
    </a>
  `,
  styles: `
    a {
      position: relative;
    }
    /* Ciano quer dizer "você", e é disso que o aviso trata. */
    .count {
      position: absolute;
      top: 0.25rem;
      left: calc(50% + 0.125rem);
      display: grid;
      place-items: center;
      min-width: 1.125rem;
      height: 1.125rem;
      padding: 0 0.25rem;
      border-radius: 999px;
      background: var(--signal);
      box-shadow: 0 0 0 2px var(--page);
      color: var(--graphite);
      font-size: 0.6875rem;
      font-weight: 700;
      line-height: 1;
    }
  `,
})
export class NotificationBell {
  private readonly notifications = inject(Notifications);
  private readonly document = inject(DOCUMENT);

  protected readonly unread = this.notifications.unread;
  protected readonly label = computed(() => {
    const count = this.unread();
    return count === 0
      ? 'Notificações'
      : `Notificações, ${count} ${count === 1 ? 'nova' : 'novas'}`;
  });

  constructor() {
    void this.notifications.refresh();
    // De minuto em minuto e ao voltar para a aba. Com a aba escondida, não pergunta nada.
    merge(interval(CHECK_EVERY), fromEvent(this.document, 'visibilitychange'))
      .pipe(
        filter(() => this.document.visibilityState === 'visible'),
        takeUntilDestroyed(),
      )
      .subscribe(() => void this.notifications.refresh());
    inject(DestroyRef).onDestroy(() => this.notifications.forget());
  }
}
