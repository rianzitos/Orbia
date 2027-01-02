import { Component, computed, effect, inject, input, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideSettings, LucideShield } from '@lucide/angular';
import { toAppError } from '../../core/errors';
import { Images } from '../../core/images';
import { PageTitle } from '../../core/page-title';
import { OrbitContext } from '../../layouts/orbit-context';
import { CommunityBanner } from '../../shared/community-banner';
import { monthOf } from '../../shared/format';
import { Loader } from '../../shared/loader';
import { MarkdownText } from '../../shared/markdown-text';
import { Notice } from '../../shared/notice';
import { FeedList } from '../feed/feed-list';
import { SortTabs, sortFromParam } from '../feed/sort-tabs';
import type { FeedQuery } from '../posts/posts';
import { VoiceInvite } from '../voice/voice-invite';
import { Communities } from './communities';
import { JoinButton } from './join-button';

@Component({
  selector: 'app-community-page',
  imports: [
    RouterLink,
    CommunityBanner,
    JoinButton,
    FeedList,
    SortTabs,
    Loader,
    Notice,
    MarkdownText,
    VoiceInvite,
    LucideSettings,
    LucideShield,
  ],
  template: `
    @if (community.error()) {
      <app-notice
        [heading]="missing() ? 'Esta comunidade não existe' : 'A comunidade não carregou'"
        [text]="problem()"
        [retryable]="!missing()"
        (retry)="community.reload()"
      >
        <a routerLink="/comunidades" class="btn btn-line">Explorar comunidades</a>
      </app-notice>
    } @else if (community.value(); as data) {
      <header>
        <!-- Em telas menores o banner aparece dentro do disco: ver orbit-layout.ts. -->
        <app-community-banner
          class="banner"
          [slug]="data.slug"
          [color]="data.color"
          [image]="data.banner_path && images.url('community-images', data.banner_path)"
          [members]="data.member_count"
          [mine]="communities.roleIn(data.id) !== null"
        />
        <h1 class="text-2xl sm:text-3xl">{{ data.name }}</h1>
        <p class="mt-3 max-w-prose text-lg text-soft">{{ data.description }}</p>

        <div class="mt-5 flex flex-wrap items-center gap-2">
          <app-join-button [community]="data" (changed)="adjustMembers($event)" />
          @if (communities.canModerate(data.id)) {
            <a class="btn btn-bare" [routerLink]="['/c', data.slug, 'moderacao']">
              <svg lucideShield aria-hidden="true"></svg> Moderação
            </a>
            <a class="btn btn-bare" [routerLink]="['/c', data.slug, 'editar']">
              <svg lucideSettings aria-hidden="true"></svg> Editar
            </a>
          }
        </div>

        <app-voice-invite class="mt-6 block" [community]="data" />

        @if (data.rules) {
          <details class="mt-5">
            <summary>Regras da comunidade</summary>
            <app-markdown-text class="mt-3 block text-sm" [text]="data.rules" />
            <p class="mt-3 text-sm text-soft">
              Valem também as <a class="link" routerLink="/regras">regras da ORBIA</a>.
            </p>
          </details>
        } @else {
          <p class="mt-5 text-sm text-soft">
            Aqui valem as <a class="link" routerLink="/regras">regras da ORBIA</a>.
          </p>
        }
        <p class="sr-only">Criada em {{ created(data.created_at) }}</p>
      </header>

      <app-sort-tabs class="mt-10 block" [sort]="query().sort" />
      <app-feed-list class="block" [query]="query()">
        <app-notice
          heading="Ninguém publicou aqui ainda"
          text="A primeira publicação costuma dar o tom da comunidade."
        >
          <a routerLink="/publicar" [queryParams]="{ em: data.slug }" class="btn btn-action"
            >Publicar</a
          >
        </app-notice>
      </app-feed-list>
    } @else {
      <app-loader label="Carregando comunidade" />
    }
  `,
  styles: `
    .banner {
      display: none;
      aspect-ratio: 4 / 1;
      margin-bottom: 1.75rem;
      border-radius: 6px;
    }
    @media (min-width: 68rem) {
      .banner {
        display: block;
      }
    }
    summary {
      width: fit-content;
      font-weight: 600;
      font-size: var(--text-sm);
      cursor: pointer;
      border-radius: 4px;
    }
  `,
})
export class CommunityPage {
  protected readonly communities = inject(Communities);
  protected readonly images = inject(Images);
  private readonly context = inject(OrbitContext);
  private readonly title = inject(PageTitle);

  readonly slug = input.required<string>();
  readonly ordem = input<string>();

  protected readonly community = resource({
    params: () => this.slug(),
    loader: ({ params: slug }) => this.communities.bySlug(slug),
  });

  protected readonly missing = computed(
    () => toAppError(this.community.error()).kind === 'not-found',
  );
  protected readonly problem = computed(() =>
    this.missing()
      ? 'O endereço pode estar errado ou ela ainda não foi criada.'
      : toAppError(this.community.error()).message,
  );

  protected readonly query = computed<FeedQuery>(() => ({
    sort: sortFromParam(this.ordem()),
    communityId: this.community.value()?.id,
  }));

  constructor() {
    effect(() => {
      // Enquanto carrega, o que já se sabe basta para o disco girar na hora.
      const community = this.community.hasValue()
        ? this.community.value()
        : this.communities.known(this.slug());
      if (community) {
        this.context.current.set(community);
        this.title.set(community.name);
      } else if (this.community.error()) {
        this.context.current.set(null);
      }
    });
  }

  protected adjustMembers(delta: number): void {
    this.community.update((data) => data && { ...data, member_count: data.member_count + delta });
  }

  protected created(date: string): string {
    return monthOf(date);
  }
}
