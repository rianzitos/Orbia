import { Component, input } from '@angular/core';
import type { Tier, TierItem } from '../../core/models';
import { TIER_COLORS } from './tier-colors';
import { TierItemTile } from './tier-item-tile';

/**
 * A tier list no formato clássico de faixas, com todos os itens à vista.
 *
 * O tabindex nas capas faz o toque contar como foco, e o foco mostra o nome. Negativo, ele
 * não cria dezenas de paradas para quem usa Tab: essa pessoa tem o botão "Nomes".
 */
@Component({
  selector: 'app-tier-rows',
  imports: [TierItemTile],
  template: `
    <dl>
      @for (tier of tiers(); track $index) {
        <div>
          <dt
            [style.background]="colors[tier.color_key].fill"
            [style.color]="colors[tier.color_key].ink"
          >
            {{ tier.label }}
          </dt>
          <dd>
            @for (item of tier.items; track $index) {
              <app-tier-item [item]="item" [attr.tabindex]="item.image_path ? -1 : null" />
            } @empty {
              <span class="py-2 text-sm text-soft">Vazia</span>
            }
          </dd>
        </div>
      }
      @if (pool().length > 0) {
        <div>
          <dt class="bg-panel">Fora</dt>
          <dd>
            @for (item of pool(); track $index) {
              <app-tier-item [item]="item" [attr.tabindex]="item.image_path ? -1 : null" />
            }
          </dd>
        </div>
      }
    </dl>
  `,
  styles: `
    dl {
      display: grid;
      gap: 0.375rem;
    }
    dl > div {
      display: grid;
      grid-template-columns: 6.5rem minmax(0, 1fr);
      min-height: 3.75rem;
    }
    dt {
      display: grid;
      place-items: center;
      padding: 0.5rem;
      border-radius: 6px;
      font-family: var(--font-display);
      font-weight: 800;
      font-size: var(--text-lg);
      line-height: 1.15;
      text-align: center;
      overflow-wrap: anywhere;
    }
    dd {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 0 0.5rem 0.75rem;
    }
    @media (max-width: 39.99rem) {
      dl > div {
        grid-template-columns: 5rem minmax(0, 1fr);
      }
      dt {
        font-size: var(--text-sm);
      }
    }
  `,
})
export class TierRows {
  protected readonly colors = TIER_COLORS;

  readonly tiers = input.required<Tier[]>();
  readonly pool = input<TierItem[]>([]);
}
