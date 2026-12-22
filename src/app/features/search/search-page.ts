import { Component, computed, inject, input, resource } from '@angular/core';
import { toAppError } from '../../core/errors';
import { OrbitContext } from '../../layouts/orbit-context';
import { Loader } from '../../shared/loader';
import { Notice } from '../../shared/notice';
import { Communities } from '../communities/communities';
import { CommunityRow } from '../communities/community-row';
import { PostEntry } from '../posts/post-entry';
import { Posts } from '../posts/posts';

@Component({
  selector: 'app-search-page',
  imports: [CommunityRow, PostEntry, Loader, Notice],
  template: `
    <h1 class="text-2xl [overflow-wrap:anywhere]">
      {{ term() ? 'Resultados para “' + term() + '”' : 'Busca' }}
    </h1>

    @if (term().length < 2) {
      <app-notice
        heading="Digite pelo menos duas letras"
        text="A busca procura em comunidades, títulos e textos. Acento não faz diferença."
      />
    } @else if (results.error()) {
      <app-notice
        heading="A busca falhou"
        [text]="problem()"
        [retryable]="true"
        (retry)="results.reload()"
      />
    } @else if (results.value(); as found) {
      @if (found.communities.length === 0 && found.posts.length === 0) {
        <app-notice heading="Nada por aqui" text="Tente uma palavra mais curta ou um sinônimo." />
      }
      @if (found.communities.length > 0) {
        <section aria-labelledby="communities" class="mt-8">
          <h2 id="communities" class="text-lg">Comunidades</h2>
          @for (community of found.communities; track community.id) {
            <app-community-row [community]="community" />
          }
        </section>
      }
      @if (found.posts.length > 0) {
        <section aria-labelledby="posts" class="mt-8">
          <h2 id="posts" class="text-lg">Publicações</h2>
          @for (post of found.posts; track post.id) {
            <app-post-entry [post]="post" (removed)="results.reload()" />
          }
        </section>
      }
    } @else {
      <app-loader label="Buscando" />
    }
  `,
})
export class SearchPage {
  private readonly communities = inject(Communities);
  private readonly posts = inject(Posts);

  readonly q = input<string>();
  protected readonly term = computed(() => (this.q() ?? '').trim());

  // As duas buscas saem juntas. O resource descarta a resposta antiga se o termo mudar.
  protected readonly results = resource({
    params: () => (this.term().length >= 2 ? this.term() : undefined),
    loader: async ({ params: term }) => {
      const [communities, posts] = await Promise.all([
        this.communities.search(term),
        this.posts.search(term),
      ]);
      return { communities, posts };
    },
  });
  protected readonly problem = computed(() => toAppError(this.results.error()).message);

  constructor() {
    inject(OrbitContext).current.set(null);
  }
}
