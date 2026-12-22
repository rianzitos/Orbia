import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { FeedSort } from '../../core/models';

/**
 * A ordenação é o próprio título da lista. Fica na URL (?ordem=recentes), então dá para
 * compartilhar o link e o botão "voltar" do navegador funciona.
 */
@Component({
  selector: 'app-sort-tabs',
  imports: [RouterLink],
  template: `
    <nav aria-label="Ordenar publicações" class="flex flex-wrap items-baseline gap-x-6">
      @for (option of options; track option.sort) {
        <a
          [routerLink]="[]"
          [queryParams]="{ ordem: option.param }"
          queryParamsHandling="merge"
          [attr.aria-current]="sort() === option.sort ? 'true' : null"
          >{{ option.label }}</a
        >
      }
    </nav>
  `,
  styles: `
    a {
      font-family: var(--font-display);
      font-weight: 800;
      font-size: var(--text-2xl);
      line-height: 1.3;
      letter-spacing: -0.03em;
      color: color-mix(in srgb, var(--soft) 75%, var(--page));
      border-radius: 4px;
      transition: color 160ms;
    }
    a:hover {
      color: var(--soft);
    }
    a[aria-current] {
      color: var(--ink);
    }
  `,
})
export class SortTabs {
  readonly sort = input.required<FeedSort>();

  protected readonly options = [
    { sort: 'hot', param: null, label: 'Populares' },
    { sort: 'recent', param: 'recentes', label: 'Recentes' },
  ] as const;
}

/** Lê a ordenação da URL. Qualquer valor desconhecido cai no padrão. */
export function sortFromParam(param: string | undefined): FeedSort {
  return param === 'recentes' ? 'recent' : 'hot';
}
