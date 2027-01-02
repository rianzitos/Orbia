import { Component, computed, inject, input, signal } from '@angular/core';
import { Images } from '../core/images';
import type { CommunityColor } from '../core/models';
import { COMMUNITY_COLORS, communityColor } from './community-colors';
import { communityGlyph } from './orbit-math';

/**
 * O símbolo de uma comunidade: o ícone que a moderação enviou ou, sem ele, um desenho feito a
 * partir do endereço, na cor dela. Quem usa pode trocar a cor pelo `color` do CSS.
 */
@Component({
  selector: 'app-community-glyph',
  host: {
    'aria-hidden': 'true',
    '[class.picture]': 'picture() !== null',
    '[style.--tint]': 'tint()',
  },
  template: `
    @if (picture(); as url) {
      <img [src]="url" alt="" loading="lazy" (error)="broken.set(url)" />
    } @else {
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-linecap="round">
        @for (arc of glyph().arcs; track $index) {
          <path [attr.d]="arc" [attr.stroke-width]="weight()" />
        }
        <circle
          class="dot"
          [attr.cx]="glyph().dot.x"
          [attr.cy]="glyph().dot.y"
          [attr.r]="weight() * 1.1"
        />
      </svg>
    }
  `,
  styles: `
    :host {
      display: inline-block;
      flex: none;
      width: 1.5rem;
      aspect-ratio: 1;
      color: var(--tint);
    }
    svg {
      display: block;
      width: 100%;
      overflow: visible;
    }
    .dot {
      fill: var(--glyph-dot, currentColor);
      stroke: none;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 50%;
    }
  `,
})
export class CommunityGlyph {
  private readonly images = inject(Images);

  readonly slug = input.required<string>();
  readonly color = input<CommunityColor | null>(null);
  /** O arquivo do ícone, se a comunidade tiver um. */
  readonly icon = input<string | null>(null);
  /** Só no formulário: o endereço de um ícone que ainda não foi salvo. */
  readonly preview = input<string | null>(null);
  /** Espessura do traço. Desenhos grandes pedem linha mais fina. */
  readonly weight = input(3.4);

  protected readonly glyph = computed(() => communityGlyph(this.slug()));
  protected readonly tint = computed(() => {
    const { deep, light } = COMMUNITY_COLORS[communityColor(this.slug(), this.color())];
    return `light-dark(${deep}, ${light})`;
  });

  // Se o ícone sumiu do servidor, o desenho entra no lugar.
  protected readonly broken = signal('');
  protected readonly picture = computed(() => {
    const path = this.icon();
    const url = this.preview() ?? (path ? this.images.url('community-images', path) : null);
    return url !== this.broken() ? url : null;
  });
}
