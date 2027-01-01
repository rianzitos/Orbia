import { Component, computed, input, linkedSignal, signal } from '@angular/core';
import type { Tier, TierItem } from '../../core/models';
import { OrbitFigure } from './orbit-figure';
import { TierRows } from './tier-rows';

type Mode = 'orbit' | 'rows';

/** Tier list na página da publicação, com as duas formas de ver. */
@Component({
  selector: 'app-tier-list-view',
  imports: [OrbitFigure, TierRows],
  template: `
    <div class="mb-3 flex gap-1">
      <div class="flex gap-1" role="group" aria-label="Forma de ver">
        <button
          type="button"
          class="btn"
          [attr.aria-pressed]="mode() === 'orbit'"
          (click)="mode.set('orbit')"
        >
          Órbita
        </button>
        <button
          type="button"
          class="btn"
          [attr.aria-pressed]="mode() === 'rows'"
          (click)="mode.set('rows')"
        >
          Faixas
        </button>
      </div>
      @if (mode() === 'rows' && hasCovers()) {
        <button
          type="button"
          class="btn ml-auto"
          [attr.aria-pressed]="showNames()"
          (click)="showNames.set(!showNames())"
        >
          Nomes
        </button>
      }
    </div>

    @if (mode() === 'orbit') {
      <app-orbit-figure class="reveal" [tiers]="tiers()" [minHeight]="460" [maxPerRing]="16" />
      <p class="mt-2 text-sm text-soft">Quanto mais perto do centro, melhor.</p>
    } @else {
      <app-tier-rows [class.names]="showNames()" [tiers]="tiers()" [pool]="pool()" />
    }
  `,
  styles: `
    button {
      min-height: 2.5rem;
      color: var(--soft);
    }
    button[aria-pressed='true'] {
      background: var(--panel);
      color: var(--ink);
    }
  `,
})
export class TierListView {
  readonly tiers = input.required<Tier[]>();
  readonly pool = input<TierItem[]>([]);

  protected readonly showNames = signal(false);
  protected readonly hasCovers = computed(() =>
    [this.pool(), ...this.tiers().map((tier) => tier.items)].flat().some((item) => item.image_path),
  );

  // Na tela estreita os nomes não cabem entre os anéis, então as faixas vêm primeiro.
  protected readonly mode = linkedSignal<Mode>(() =>
    this.tiers() && globalThis.matchMedia?.('(max-width: 39.99rem)').matches ? 'rows' : 'orbit',
  );
}
