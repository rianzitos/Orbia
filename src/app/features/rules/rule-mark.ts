import { Component, input } from '@angular/core';
import type { Mark } from './rules';

/** O desenho de uma regra. Com `drawn`, o traço se desenha ao aparecer. */
@Component({
  selector: 'app-rule-mark',
  host: { 'aria-hidden': 'true', '[class.drawn]': 'drawn()' },
  template: `
    <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-linecap="round">
      @for (path of mark().paths; track $index) {
        <path [attr.d]="path" [attr.stroke-width]="weight()" pathLength="1" />
      }
      <circle [attr.cx]="mark().dot.x" [attr.cy]="mark().dot.y" [attr.r]="weight() * 1.2" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      flex: none;
      width: 1.625rem;
      aspect-ratio: 1;
    }
    svg {
      display: block;
      width: 100%;
      overflow: visible;
    }
    circle {
      fill: var(--glyph-dot, currentColor);
      stroke: none;
    }

    :host(.drawn) path {
      stroke-dasharray: 1;
      animation: draw 620ms var(--ease-orbit) backwards;
    }
    :host(.drawn) circle {
      animation: land 300ms 260ms var(--ease-orbit) backwards;
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes draw {
      from {
        stroke-dashoffset: 1;
      }
    }
    @keyframes land {
      from {
        scale: 0;
      }
    }
  `,
})
export class RuleMark {
  readonly mark = input.required<Mark>();
  /** Espessura do traço. Desenhos grandes pedem linha mais fina. */
  readonly weight = input(3.2);
  readonly drawn = input(false);
}
