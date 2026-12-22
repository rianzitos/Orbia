import { Component, computed, input } from '@angular/core';
import { communityGlyph } from './orbit-math';

/** O símbolo de uma comunidade, desenhado a partir do endereço dela. */
@Component({
  selector: 'app-community-glyph',
  host: { 'aria-hidden': 'true' },
  template: `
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
  `,
  styles: `
    :host {
      display: inline-block;
      flex: none;
      width: 1.5rem;
      aspect-ratio: 1;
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
  `,
})
export class CommunityGlyph {
  readonly slug = input.required<string>();
  /** Espessura do traço. Desenhos grandes pedem linha mais fina. */
  readonly weight = input(3.4);

  protected readonly glyph = computed(() => communityGlyph(this.slug()));
}
