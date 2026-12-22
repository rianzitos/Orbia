import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { type AppError, toAppError } from '../../core/errors';
import type { FeedPost } from '../../core/models';
import { type Cursor, type FeedQuery, Posts } from '../posts/posts';

type Status = 'loading' | 'loading-more' | 'ready' | 'error';

/**
 * Estado de uma lista de publicações que cresce por páginas.
 *
 * Não é um serviço global: cada lista declara `providers: [FeedStore]` e ganha a sua.
 */
@Injectable()
export class FeedStore {
  private readonly source = inject(Posts);

  private readonly state = signal<{ posts: FeedPost[]; next: Cursor | null }>({
    posts: [],
    next: null,
  });
  private readonly status = signal<Status>('loading');
  private readonly failure = signal<AppError | null>(null);

  readonly posts = computed(() => this.state().posts);
  readonly hasMore = computed(() => this.state().next !== null);
  readonly isLoading = computed(() => this.status() === 'loading');
  readonly isLoadingMore = computed(() => this.status() === 'loading-more');
  readonly isEmpty = computed(() => this.status() === 'ready' && this.posts().length === 0);
  readonly error = this.failure.asReadonly();

  private query: FeedQuery | null = null;
  private request: AbortController | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.abort());
  }

  /** Começa do zero com outro filtro ou ordenação. */
  async open(query: FeedQuery): Promise<void> {
    this.query = query;
    this.state.set({ posts: [], next: null });
    this.status.set('loading');
    await this.fetch(null);
  }

  async more(): Promise<void> {
    if (this.status() !== 'ready' || !this.hasMore()) {
      return;
    }
    this.status.set('loading-more');
    await this.fetch(this.state().next);
  }

  /** Continua de onde a falha aconteceu, sem perder o que já estava na tela. */
  async retry(): Promise<void> {
    this.status.set(this.posts().length > 0 ? 'loading-more' : 'loading');
    await this.fetch(this.state().next);
  }

  drop(postId: string): void {
    this.state.update((state) => ({
      ...state,
      posts: state.posts.filter((post) => post.id !== postId),
    }));
  }

  private async fetch(after: Cursor | null): Promise<void> {
    if (!this.query) {
      return;
    }
    // Trocar de filtro rápido deixa pedidos no ar. Cancelar o anterior impede que uma
    // resposta atrasada sobrescreva a lista certa.
    this.request?.abort();
    const request = (this.request = new AbortController());
    this.failure.set(null);

    try {
      const page = await this.source.feed(this.query, after, request.signal);
      if (request.signal.aborted) {
        return;
      }
      this.state.update((state) => ({ posts: [...state.posts, ...page.posts], next: page.next }));
      this.status.set('ready');
    } catch (error) {
      if (!request.signal.aborted) {
        this.failure.set(toAppError(error));
        this.status.set('error');
      }
    }
  }
}
