import { Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { Images } from '../../core/images';
import type { Tier, TierItem } from '../../core/models';
import { RING_GAP, arcPath, layoutOrbit } from '../../shared/orbit-math';
import { TIER_COLORS } from './tier-colors';

/** Abaixo desta largura os nomes não cabem entre os anéis: ficam só os pontos. */
const NARROW = 520;

/**
 * A tier list como órbitas: cada categoria é um anel e quanto mais perto do centro,
 * melhor. A abertura do anel guarda o nome da categoria.
 */
@Component({
  selector: 'app-orbit-figure',
  template: `
    <figure>
      <div class="sky" [style.height.px]="layout().height" aria-hidden="true">
        <svg [attr.viewBox]="viewBox()" fill="none">
          <circle class="center" cx="0" [attr.cy]="layout().height / 2" r="15" />
          @for (ring of rings(); track $index) {
            <g [attr.stroke]="ring.color" [style.--order]="$index">
              @for (arc of ring.arcs; track $index) {
                <path [attr.d]="arc" stroke-width="2.5" stroke-linecap="round" />
              }
            </g>
          }
        </svg>

        @for (ring of rings(); track $index) {
          <div class="band" [style.--order]="$index" [style.--color]="ring.color">
            <span class="tier" [style.left.px]="ring.radius" [style.top.px]="layout().height / 2">{{
              ring.label
            }}</span>
            @for (node of ring.nodes; track $index) {
              <span
                class="node"
                [class.pictured]="node.item?.image_path && !isNarrow()"
                [style.left.px]="node.x"
                [style.top.px]="node.y"
              >
                @if (node.item?.image_path; as path) {
                  <img [src]="images.smallUrl(path)" alt="" loading="lazy" />
                } @else {
                  <i></i>
                }
                @if (!isNarrow()) {
                  <b [style.max-width.px]="node.room - 30">{{
                    node.item?.label ?? '+' + node.hidden
                  }}</b>
                }
              </span>
            }
          </div>
        }
      </div>

      <figcaption [class.sr-only]="!isNarrow() || tiers()[0].items.length === 0">
        @if (isNarrow()) {
          <span aria-hidden="true">
            <b>{{ tiers()[0].label }}:</b> {{ names(tiers()[0].items) }}
          </span>
        }
        <ol class="sr-only">
          @for (tier of tiers(); track $index) {
            <li>{{ tier.label }}: {{ names(tier.items) || 'vazia' }}</li>
          }
        </ol>
      </figcaption>
    </figure>
  `,
  styleUrl: './orbit-figure.css',
})
export class OrbitFigure {
  protected readonly images = inject(Images);

  readonly tiers = input.required<Tier[]>();
  readonly minHeight = input(340);
  readonly maxPerRing = input(9);

  private readonly width = signal(720);
  protected readonly isNarrow = computed(() => this.width() < NARROW);

  protected readonly layout = computed(() => {
    const hasPictures = this.tiers().some((tier) => tier.items.some((item) => item.image_path));
    return layoutOrbit<TierItem>({
      rings: this.tiers().map((tier) => tier.items),
      width: this.width(),
      minHeight: this.isNarrow() ? 220 : this.minHeight(),
      rowHeight: this.isNarrow() ? 16 : hasPictures ? 46 : 27,
      maxPerRing: this.maxPerRing(),
    });
  });

  protected readonly viewBox = computed(() => `0 0 ${this.width()} ${this.layout().height}`);

  protected readonly rings = computed(() => {
    const { rings, height } = this.layout();
    return rings.map((ring, index) => {
      const tier = this.tiers()[index];
      const opening = (Math.asin(RING_GAP / ring.radius) * 180) / Math.PI;
      return {
        ...ring,
        label: tier.label,
        color: TIER_COLORS[tier.color_key].fill,
        arcs: [
          arcPath(0, height / 2, ring.radius, -90, -opening),
          arcPath(0, height / 2, ring.radius, opening, 90),
        ],
      };
    });
  });

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(([entry]) => {
        const width = Math.round(entry.contentRect.width);
        if (width > 0) {
          this.width.set(width);
        }
      });
      observer.observe(element);
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
  }

  protected names(items: TierItem[]): string {
    return items.map((item) => item.label).join(', ');
  }
}
