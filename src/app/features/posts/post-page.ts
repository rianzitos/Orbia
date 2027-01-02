import { Component, computed, effect, inject, input, resource } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideCopyPlus, LucideShare2 } from '@lucide/angular';
import { toAppError } from '../../core/errors';
import { Images } from '../../core/images';
import { PageTitle } from '../../core/page-title';
import { Session } from '../../core/session';
import { OrbitContext } from '../../layouts/orbit-context';
import { AuthorName } from '../../shared/author-name';
import { CommunityGlyph } from '../../shared/community-glyph';
import { Loader } from '../../shared/loader';
import { MarkdownText } from '../../shared/markdown-text';
import { Notice } from '../../shared/notice';
import { TimeAgo } from '../../shared/time-ago';
import { Communities } from '../communities/communities';
import { TierListView } from '../tier-lists/tier-list-view';
import { CommentSection } from './comment-section';
import { PostMenu } from './post-menu';
import { Posts } from './posts';
import { SharePost } from './share-post';
import { VoteRing } from './vote-ring';

@Component({
  selector: 'app-post-page',
  imports: [
    RouterLink,
    AuthorName,
    CommunityGlyph,
    TimeAgo,
    MarkdownText,
    TierListView,
    VoteRing,
    PostMenu,
    CommentSection,
    Loader,
    Notice,
    LucideCopyPlus,
    LucideShare2,
  ],
  template: `
    @if (post.error()) {
      <app-notice
        [heading]="missing() ? 'Esta publicação não está mais aqui' : 'A publicação não carregou'"
        [text]="
          missing()
            ? 'Ela pode ter sido excluída por quem publicou ou removida pela moderação.'
            : problem()
        "
        [retryable]="!missing()"
        (retry)="post.reload()"
      >
        <a routerLink="/" class="btn btn-line">Ver o feed</a>
      </app-notice>
    } @else if (post.value(); as data) {
      <article>
        @if (data.removed_at) {
          <p class="mb-6 rounded-md bg-panel p-4 text-sm">
            Removida pela moderação. Só você e quem modera a comunidade ainda veem esta página.
          </p>
        }

        <p class="flex flex-wrap items-center gap-x-3 text-sm text-soft">
          <a
            class="inline-flex items-center gap-2 font-bold text-ink hover:underline"
            [routerLink]="['/c', data.community_slug]"
          >
            <app-community-glyph
              class="!w-5"
              [slug]="data.community_slug"
              [color]="data.community_color"
              [icon]="data.community_icon_path"
            />{{ data.community_name }}
          </a>
          <span>
            <app-author-name [username]="data.author_username" [name]="data.author_name" />,
            <app-time-ago [date]="data.created_at" />
            @if (data.updated_at && !data.deleted_at) {
              (editada)
            }
          </span>
        </p>

        <h1 class="mt-3 text-2xl [overflow-wrap:anywhere] sm:text-3xl">{{ data.title }}</h1>
        @if (data.origin; as origin) {
          <p class="mt-2 text-sm text-soft">
            Versão da
            <a class="link" [routerLink]="['/p', origin.id]"
              >tier list de {{ origin.author_name }}</a
            >
          </p>
        }

        @if (data.deleted_at) {
          <p class="mt-5 max-w-prose text-soft">
            Quem publicou excluiu a conta e apagou o que tinha escrito aqui. A conversa continua.
          </p>
        }
        @if (data.image_path; as path) {
          <a
            class="mt-6 block"
            [href]="images.url('post-images', path)"
            target="_blank"
            rel="noopener"
          >
            <img
              class="h-auto w-full rounded-md bg-panel"
              [src]="images.url('post-images', path)"
              [attr.width]="data.image_width"
              [attr.height]="data.image_height"
              [alt]="data.image_alt || data.title"
            />
            <span class="sr-only">(abrir imagem em outra aba)</span>
          </a>
        }
        @if (data.body) {
          <app-markdown-text class="mt-5 block max-w-prose" [text]="data.body" />
        }
        @if (data.tiers; as tiers) {
          <app-tier-list-view
            class="mt-6 block"
            [tiers]="tiers"
            [pool]="data.pool"
            [heading]="data.title"
            [byline]="'Por ' + data.author_name + ', em ' + data.community_name"
          />
          @if (!data.removed_at && !session.isMe(data.author_id)) {
            <a class="btn btn-line mt-5" routerLink="/publicar" [queryParams]="{ de: data.id }">
              <svg lucideCopyPlus aria-hidden="true"></svg> Fazer a minha versão
            </a>
          }
        }

        <div class="mt-6 -ml-3 flex items-center justify-between">
          <app-vote-ring [post]="data" />
          <div class="flex items-center">
            <button type="button" class="btn btn-bare" (click)="sharing.share(data)">
              <svg lucideShare2 aria-hidden="true"></svg>
              <!-- Nos celulares mais estreitos só cabe o desenho. -->
              <span class="max-[22.5rem]:sr-only">Compartilhar</span>
            </button>
            <app-post-menu [post]="data" (removed)="leave(data.community_slug)" />
          </div>
        </div>
      </article>

      <app-comment-section
        id="comentarios"
        class="mt-10 block scroll-mt-24"
        [postId]="data.id"
        [communityId]="data.community_id"
        [isOpen]="!data.removed_at"
      />
    } @else {
      <app-loader label="Carregando publicação" />
    }
  `,
})
export class PostPage {
  private readonly posts = inject(Posts);
  private readonly communities = inject(Communities);
  protected readonly session = inject(Session);
  protected readonly sharing = inject(SharePost);
  private readonly context = inject(OrbitContext);
  private readonly title = inject(PageTitle);
  private readonly router = inject(Router);
  protected readonly images = inject(Images);

  readonly id = input.required<string>();

  protected readonly post = resource({
    // userId entra nos parâmetros porque "meu voto" depende de quem está logado.
    params: () => ({ id: this.id(), viewer: this.session.userId() }),
    loader: ({ params }) => this.posts.byId(params.id),
  });
  protected readonly missing = computed(() => toAppError(this.post.error()).kind === 'not-found');
  protected readonly problem = computed(() => toAppError(this.post.error()).message);

  // Encadeado: só começa quando a publicação chega e diz qual é a comunidade.
  private readonly community = resource({
    params: () => (this.post.hasValue() ? this.post.value().community_slug : undefined),
    loader: async ({ params: slug }) =>
      this.communities.known(slug) ?? this.communities.bySlug(slug),
  });

  constructor() {
    effect(() => {
      if (this.post.hasValue()) {
        this.title.set(this.post.value().title);
      }
    });
    effect(() => {
      if (this.community.hasValue()) {
        this.context.current.set(this.community.value());
      } else if (this.post.error()) {
        this.context.current.set(null);
      }
    });
  }

  protected leave(slug: string): void {
    void this.router.navigate(['/c', slug]);
  }
}
