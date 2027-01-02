import { Component, computed, effect, inject, input, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import { PageTitle } from '../../core/page-title';
import { Session } from '../../core/session';
import { OrbitContext } from '../../layouts/orbit-context';
import { Avatar } from '../../shared/avatar';
import { monthOf } from '../../shared/format';
import { Loader } from '../../shared/loader';
import { Notice } from '../../shared/notice';
import { FeedList } from '../feed/feed-list';
import type { FeedQuery } from '../posts/posts';
import { Profiles } from './profiles';

@Component({
  selector: 'app-profile-page',
  imports: [RouterLink, Avatar, FeedList, Loader, Notice],
  template: `
    @if (profile.error()) {
      <app-notice
        [heading]="missing() ? 'Ninguém com este nome' : 'O perfil não carregou'"
        [text]="
          missing()
            ? 'O endereço pode estar errado ou a pessoa mudou de nome de usuário.'
            : problem()
        "
        [retryable]="!missing()"
        (retry)="profile.reload()"
      />
    } @else if (profile.value(); as person) {
      <header class="flex items-start gap-5">
        <app-avatar class="photo" [person]="person" />
        <div class="min-w-0 pt-1">
          <h1 class="text-2xl [overflow-wrap:anywhere]">{{ person.display_name }}</h1>
          <p class="mt-1 text-sm text-soft">
            {{ '@' + person.username }}, por aqui desde {{ since() }}
          </p>
        </div>
      </header>
      @if (person.bio) {
        <p class="mt-5 max-w-prose whitespace-pre-line">{{ person.bio }}</p>
      }
      @if (isMe()) {
        <a routerLink="/conta" class="btn btn-line mt-5">Editar perfil</a>
      }

      <h2 class="mt-12 mb-2 text-xl">Publicações</h2>
      <app-feed-list [query]="query()">
        <p class="py-6 text-soft">
          {{ isMe() ? 'Você ainda não publicou nada.' : 'Nada publicado ainda.' }}
          @if (isMe()) {
            <a class="link" routerLink="/publicar">Publicar agora</a>
          }
        </p>
      </app-feed-list>
    } @else {
      <app-loader label="Carregando perfil" />
    }
  `,
  styles: `
    .photo {
      width: 5rem;
    }
  `,
})
export class ProfilePage {
  private readonly profiles = inject(Profiles);
  private readonly session = inject(Session);
  private readonly title = inject(PageTitle);

  readonly username = input.required<string>();

  protected readonly profile = resource({
    params: () => this.username(),
    loader: ({ params: username }) => this.profiles.byUsername(username),
  });
  private readonly person = computed(() =>
    this.profile.hasValue() ? this.profile.value() : undefined,
  );

  protected readonly missing = computed(
    () => toAppError(this.profile.error()).kind === 'not-found',
  );
  protected readonly problem = computed(() => toAppError(this.profile.error()).message);
  protected readonly isMe = computed(() => this.person()?.id === this.session.userId());
  protected readonly since = computed(() => monthOf(this.person()?.created_at ?? ''));
  protected readonly query = computed<FeedQuery>(() => ({
    sort: 'recent',
    authorId: this.person()?.id,
  }));

  constructor() {
    inject(OrbitContext).current.set(null);
    effect(() => {
      const person = this.person();
      if (person) {
        this.title.set(person.display_name);
      }
    });
  }
}
