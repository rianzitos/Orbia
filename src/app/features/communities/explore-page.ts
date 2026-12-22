import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import { OrbitContext } from '../../layouts/orbit-context';
import { Loader } from '../../shared/loader';
import { Notice } from '../../shared/notice';
import { Communities } from './communities';
import { CommunityRow } from './community-row';

@Component({
  selector: 'app-explore-page',
  imports: [RouterLink, CommunityRow, Loader, Notice],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <h1 class="text-2xl sm:text-3xl">Explorar comunidades</h1>
      <a routerLink="/comunidades/nova" class="btn btn-line">Criar comunidade</a>
    </div>

    @if (list.error()) {
      <app-notice
        heading="A lista não carregou"
        [text]="problem()"
        [retryable]="true"
        (retry)="list.reload()"
      />
    } @else if (list.value(); as communities) {
      <ul class="mt-6">
        @for (community of communities; track community.id) {
          <li><app-community-row [community]="community" /></li>
        } @empty {
          <li>
            <app-notice
              heading="Nenhuma comunidade ainda"
              text="Crie a primeira e chame quem gosta do mesmo assunto."
            />
          </li>
        }
      </ul>
    } @else {
      <app-loader label="Carregando comunidades" />
    }
  `,
})
export class ExplorePage {
  private readonly communities = inject(Communities);

  protected readonly list = resource({ loader: () => this.communities.list({ limit: 100 }) });
  protected readonly problem = computed(() => toAppError(this.list.error()).message);

  constructor() {
    inject(OrbitContext).current.set(null);
  }
}
