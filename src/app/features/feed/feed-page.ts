import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../core/session';
import { OrbitContext } from '../../layouts/orbit-context';
import { Notice } from '../../shared/notice';
import type { FeedQuery } from '../posts/posts';
import { FeedList } from './feed-list';
import { SortTabs, sortFromParam } from './sort-tabs';

@Component({
  selector: 'app-feed-page',
  imports: [FeedList, SortTabs, Notice, RouterLink],
  template: `
    <h1 class="sr-only">Publicações</h1>
    <app-sort-tabs [sort]="query().sort" />

    @if (session.isSignedIn()) {
      <p class="mt-1 text-sm text-soft">
        @if (query().onlyMine) {
          Só das comunidades em que você está.
          <a class="link" routerLink="/" [queryParams]="{ de: null }" queryParamsHandling="merge"
            >Ver todas</a
          >
        } @else {
          De todas as comunidades.
          <a
            class="link"
            routerLink="/"
            [queryParams]="{ de: 'minhas' }"
            queryParamsHandling="merge"
            >Ver só as minhas</a
          >
        }
      </p>
    }

    <app-feed-list class="block" [query]="query()">
      @if (query().onlyMine) {
        <app-notice
          heading="Sua órbita está quieta"
          text="Entre em algumas comunidades e as publicações delas aparecem aqui."
        >
          <a routerLink="/comunidades" class="btn btn-action">Explorar comunidades</a>
        </app-notice>
      } @else {
        <app-notice
          heading="Ainda não há publicações"
          text="Escolha uma comunidade e comece a primeira conversa."
        >
          <a routerLink="/publicar" class="btn btn-action">Publicar</a>
        </app-notice>
      }
    </app-feed-list>
  `,
})
export class FeedPage {
  protected readonly session = inject(Session);

  /** ?ordem=recentes */
  readonly ordem = input<string>();
  /** ?de=minhas */
  readonly de = input<string>();

  protected readonly query = computed<FeedQuery>(() => ({
    sort: sortFromParam(this.ordem()),
    onlyMine: this.de() === 'minhas' && this.session.isSignedIn(),
  }));

  constructor() {
    inject(OrbitContext).current.set(null);
  }
}
