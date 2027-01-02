import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChevronUp } from '@lucide/angular';
import { toAppError } from '../../core/errors';
import { Session } from '../../core/session';
import { Avatar } from '../../shared/avatar';
import { CommunityGlyph } from '../../shared/community-glyph';
import { plainText, plural } from '../../shared/format';
import { Loader } from '../../shared/loader';
import { Notice } from '../../shared/notice';
import { TimeAgo } from '../../shared/time-ago';
import { Communities } from '../communities/communities';
import { type Notification, Notifications } from './notifications';

@Component({
  selector: 'app-notifications-page',
  imports: [RouterLink, Avatar, CommunityGlyph, TimeAgo, Loader, Notice, LucideChevronUp],
  template: `
    <div class="page-column">
      <div class="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl">Notificações</h1>
        @if (list.hasValue() && !list.isLoading() && notifications.unread() > 0) {
          <button type="button" class="btn btn-line" (click)="list.reload()">
            Mostrar {{ plural(notifications.unread(), 'nova') }}
          </button>
        }
      </div>

      @if (list.error()) {
        <app-notice
          heading="As notificações não carregaram"
          [text]="problem()"
          [retryable]="true"
          (retry)="list.reload()"
        />
      } @else if (list.hasValue()) {
        @for (group of groups(); track group.heading) {
          <section class="mt-8" [attr.aria-labelledby]="group.id">
            <h2 class="text-lg" [id]="group.id">{{ group.heading }}</h2>
            <ul class="mt-1">
              @for (item of group.items; track item.key) {
                <li>
                  <a
                    class="entry"
                    [routerLink]="linkOf(item)"
                    [fragment]="'commentId' in item ? 'comentario-' + item.commentId : undefined"
                    (click)="notifications.follow(item)"
                  >
                    @switch (item.kind) {
                      @case ('votes') {
                        <span class="votes" aria-hidden="true"><svg lucideChevronUp></svg></span>
                        <p class="self-center">
                          <strong>{{ plural(item.voteCount, 'voto') }} a favor</strong> em “{{
                            item.postTitle
                          }}” <app-time-ago class="when" [date]="item.happenedAt" />
                        </p>
                      }
                      @case ('owner') {
                        @let community = communities.known(item.communitySlug);
                        <app-community-glyph
                          class="face"
                          [slug]="item.communitySlug"
                          [color]="community?.color ?? null"
                          [icon]="community?.icon_path ?? null"
                        />
                        <div>
                          <p>
                            Você agora é responsável por <strong>{{ item.communityName }}</strong>
                            <app-time-ago class="when" [date]="item.happenedAt" />
                          </p>
                          <p class="text-soft">Quem cuidava da comunidade excluiu a conta.</p>
                        </div>
                      }
                      @default {
                        <app-avatar class="face" [person]="item.actor" />
                        <div class="min-w-0">
                          <p>
                            <strong>{{ item.actorName }}</strong>
                            {{ item.kind === 'reply' ? 'respondeu você em' : 'comentou em' }}
                            “{{ item.postTitle }}”
                            <app-time-ago class="when" [date]="item.happenedAt" />
                          </p>
                          <p class="excerpt">{{ plainText(item.excerpt) }}</p>
                        </div>
                      }
                    }
                  </a>
                </li>
              }
            </ul>
          </section>
        } @empty {
          <app-notice
            heading="Nada por aqui ainda"
            text="Quando alguém comentar no que você publicou, responder você ou votar a favor, aparece aqui."
          >
            <a routerLink="/" class="btn btn-line">Ver o feed</a>
          </app-notice>
        }
      } @else {
        <app-loader label="Carregando notificações" />
      }
    </div>
  `,
  styles: `
    .entry {
      display: grid;
      grid-template-columns: 2.5rem minmax(0, 1fr);
      align-items: start;
      gap: 0.875rem;
      margin: 0 -0.75rem;
      padding: 0.875rem 0.75rem;
      border-radius: 14px;
      overflow-wrap: anywhere;
    }
    .entry:hover {
      background: var(--panel);
    }
    .entry:focus-visible {
      outline-offset: -2px;
    }
    .face,
    .votes {
      width: 2.5rem;
    }
    /* O anel do voto, do tamanho de um rosto. */
    .votes {
      display: grid;
      place-items: center;
      aspect-ratio: 1;
      border: 2.5px solid var(--violet);
      border-radius: 50%;
    }
    .votes svg {
      width: 1.25rem;
      height: 1.25rem;
    }
    .when {
      margin-left: 0.25rem;
      font-size: var(--text-sm);
      color: var(--soft);
      white-space: nowrap;
    }
    .excerpt {
      display: -webkit-box;
      margin-top: 0.125rem;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      color: var(--soft);
    }
  `,
})
export class NotificationsPage {
  private readonly session = inject(Session);
  protected readonly notifications = inject(Notifications);
  protected readonly communities = inject(Communities);

  protected readonly plural = plural;
  protected readonly plainText = plainText;

  protected linkOf(item: Notification): string[] {
    return item.kind === 'owner' ? ['/c', item.communitySlug] : ['/p', item.postId];
  }

  protected readonly list = resource({
    params: () => this.session.userId() ?? undefined,
    loader: () => this.notifications.open(),
  });
  protected readonly problem = computed(() => toAppError(this.list.error()).message);

  protected readonly groups = computed(() => {
    const items = this.list.hasValue() ? this.list.value() : [];
    return [
      { id: 'novas', heading: 'Novas', items: items.filter((item) => item.isNew) },
      { id: 'vistas', heading: 'Já vistas', items: items.filter((item) => !item.isNew) },
    ].filter((group) => group.items.length > 0);
  });
}
