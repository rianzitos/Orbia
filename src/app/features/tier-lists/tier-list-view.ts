import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { LucideDownload } from '@lucide/angular';
import { AppError } from '../../core/errors';
import { Images } from '../../core/images';
import type { Tier, TierItem } from '../../core/models';
import { Toasts } from '../../shared/toasts';
import { OrbitFigure } from './orbit-figure';
import { imageFileName, tierImage } from './tier-image';
import { TierRows } from './tier-rows';

type Mode = 'orbit' | 'rows';

/** Tier list na página da publicação, com as duas formas de ver e o botão de baixar. */
@Component({
  selector: 'app-tier-list-view',
  imports: [OrbitFigure, TierRows, LucideDownload],
  template: `
    <div class="mb-3 flex gap-1">
      <div class="mr-auto flex gap-1" role="group" aria-label="Forma de ver">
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
          class="btn"
          [attr.aria-pressed]="showNames()"
          (click)="showNames.set(!showNames())"
        >
          Nomes
        </button>
      }
      <button type="button" class="btn" [attr.aria-busy]="isSaving()" (click)="save()">
        <svg lucideDownload aria-hidden="true"></svg>
        <span class="max-sm:sr-only">{{ isSaving() ? 'Preparando…' : 'Baixar imagem' }}</span>
      </button>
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
    button:hover {
      color: var(--ink);
    }
    @media (max-width: 39.99rem) {
      .btn {
        padding-inline: 1rem;
      }
    }
  `,
})
export class TierListView {
  private readonly images = inject(Images);
  private readonly toasts = inject(Toasts);

  readonly tiers = input.required<Tier[]>();
  readonly pool = input<TierItem[]>([]);
  /** Título e autoria, que vão escritos na imagem baixada. */
  readonly heading = input.required<string>();
  readonly byline = input.required<string>();

  protected readonly showNames = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly hasCovers = computed(() =>
    [this.pool(), ...this.tiers().map((tier) => tier.items)].flat().some((item) => item.image_path),
  );

  // Na tela estreita os nomes não cabem entre os anéis, então as faixas vêm primeiro.
  protected readonly mode = linkedSignal<Mode>(() =>
    this.tiers() && globalThis.matchMedia?.('(max-width: 39.99rem)').matches ? 'rows' : 'orbit',
  );

  protected async save(): Promise<void> {
    // Sem `disabled` no botão: ele faria o foco do teclado se perder.
    if (this.isSaving()) {
      return;
    }
    this.isSaving.set(true);
    try {
      const file = await tierImage(
        {
          title: this.heading(),
          byline: this.byline(),
          tiers: this.tiers(),
          pool: this.pool(),
          site: location.host,
        },
        (item) => this.images.itemUrl(item),
      );
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = imageFileName(this.heading());
      link.click();
      // O Safari ainda está lendo o endereço quando click() volta.
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    } catch (cause) {
      this.toasts.error(
        new AppError('Não deu para gerar a imagem. Tente de novo.', 'unknown', { cause }),
      );
    } finally {
      this.isSaving.set(false);
    }
  }
}
