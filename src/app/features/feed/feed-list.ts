import { Component, effect, inject, input } from '@angular/core';
import { InView } from '../../shared/in-view';
import { Loader } from '../../shared/loader';
import { Notice } from '../../shared/notice';
import { PostEntry } from '../posts/post-entry';
import type { FeedQuery } from '../posts/posts';
import { FeedStore } from './feed-store';

/** Lista de publicações com carregamento incremental. O conteúdo projetado é o estado vazio. */
@Component({
  selector: 'app-feed-list',
  imports: [PostEntry, InView, Loader, Notice],
  providers: [FeedStore],
  template: `
    @for (post of feed.posts(); track post.id) {
      <app-post-entry
        [post]="post"
        [showCommunity]="!query().communityId"
        (removed)="feed.drop(post.id)"
      />
    }

    @if (feed.error(); as error) {
      <app-notice
        heading="O feed não carregou"
        [text]="error.message"
        [retryable]="true"
        (retry)="feed.retry()"
      />
    } @else if (feed.isLoading()) {
      <app-loader label="Carregando publicações" />
    } @else if (feed.isEmpty()) {
      <ng-content />
    } @else if (feed.isLoadingMore()) {
      <app-loader label="Carregando mais publicações" />
    } @else if (feed.hasMore()) {
      <button
        type="button"
        class="btn btn-line mt-6"
        (appInView)="feed.more()"
        (click)="feed.more()"
      >
        Carregar mais
      </button>
    } @else {
      <p class="pt-8 text-sm text-soft">Você chegou ao fim.</p>
    }
  `,
})
export class FeedList {
  readonly query = input.required<FeedQuery>();

  protected readonly feed = inject(FeedStore);

  constructor() {
    // Toda vez que o filtro muda, a lista recomeça.
    effect(() => void this.feed.open(this.query()));
  }
}
