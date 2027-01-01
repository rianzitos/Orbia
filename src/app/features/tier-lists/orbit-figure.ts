import { Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { Images } from '../../core/images';
import type { Tier, TierItem } from '../../core/models';
import { RING_GAP, arcPath, layoutOrbit } from '../../shared/orbit-math';
import { TIER_COLORS } from './tier-colors';

/** Abaixo desta largura os nomes não cabem entre os anéis: ficam só os pontos e as capas. */
const NARROW = 520;

/** Altura das capas e distância entre elas, na figura larga e na estreita. */
const COVER = { wide: 58, narrow: 38, gap: 6 };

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
            <span
              class="tier"
              [style.left.px]="ring.radius"
              [style.top.px]="layout().height / 2"
              [style.max-width.px]="ring.labelWidth"
              >{{ ring.label }}</span
            >
            @for (node of ring.nodes; track $index) {
              @if (node.cover; as src) {
                <!-- O tabindex faz o toque contar como foco, e o foco mostra o nome. -->
                <span
                  class="cover"
                  tabindex="-1"
                  [class.low]="node.y > layout().height / 2"
                  [class.late]="node.x > width() / 2"
                  [style.left.px]="node.x"
                  [style.top.px]="node.y"
                >
                  <img
                    [src]="src"
                    alt=""
                    loading="lazy"
                    [style.height.px]="coverHeight()"
                    [style.max-width.px]="node.coverWidth"
                    (error)="forget(src)"
                  />
                  <b>{{ node.item?.label }}</b>
                </span>
              } @else {
                <span class="node" [style.left.px]="node.x" [style.top.px]="node.y">
                  <i></i>
                  @if (node.hidden > 0 || (!isNarrow() && node.nameWidth >= 32)) {
                    <b [style.max-width.px]="node.hidden > 0 ? null : node.nameWidth">{{
                      node.item?.label ?? '+' + node.hidden
                    }}</b>
                  }
                </span>
              }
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

  protected readonly width = signal(720);
  protected readonly isNarrow = computed(() => this.width() < NARROW);

  protected readonly coverHeight = computed(() => (this.isNarrow() ? COVER.narrow : COVER.wide));

  // Capa que não abre vira um item de texto, com ponto e nome.
  private readonly broken = signal<ReadonlySet<string>>(new Set());

  protected readonly layout = computed(() => {
    const hasCovers = this.tiers().some((tier) => tier.items.some((item) => this.coverOf(item)));
    return layoutOrbit<TierItem>({
      rings: this.tiers().map((tier) => tier.items),
      width: this.width(),
      minHeight: this.isNarrow() ? 220 : this.minHeight(),
      rowHeight: hasCovers ? this.coverHeight() + COVER.gap : this.isNarrow() ? 16 : 27,
      // Capa ocupa o dobro de um nome. Com menos por anel, a figura não fica alta demais.
      maxPerRing: hasCovers ? Math.ceil(this.maxPerRing() * 0.75) : this.maxPerRing(),
    });
  });

  protected readonly viewBox = computed(() => `0 0 ${this.width()} ${this.layout().height}`);

  protected readonly rings = computed(() => {
    const { rings, height } = this.layout();
    const size = this.coverHeight();
    return rings.map((ring, index) => {
      const tier = this.tiers()[index];
      const nextHasCovers = this.tiers()[index + 1]?.items.some((item) => this.coverOf(item));
      const opening = (Math.asin(RING_GAP / ring.radius) * 180) / Math.PI;
      return {
        ...ring,
        label: tier.label,
        // Com muitas categorias os anéis ficam juntos: o nome de um não invade o do outro.
        labelWidth: Math.min(112, (rings[1]?.radius ?? 200) - rings[0].radius - 8),
        color: TIER_COLORS[tier.color_key].fill,
        nodes: ring.nodes.map((node) => ({
          ...node,
          cover: node.item && this.coverOf(node.item),
          // Até onde a capa vai sem encostar no próximo anel nem passar da borda esquerda.
          coverWidth: Math.min(size * 1.6, Math.max(size * 0.7, node.room - 10), 2 * node.x - 8),
          nameWidth: node.room - (nextHasCovers ? 30 + size / 2 : 30),
        })),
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

  protected forget(url: string): void {
    this.broken.update((urls) => new Set(urls).add(url));
  }

  private coverOf(item: TierItem): string | null {
    const url = this.images.itemUrl(item);
    return url && !this.broken().has(url) ? url : null;
  }

  protected names(items: TierItem[]): string {
    return items.map((item) => item.label).join(', ');
  }
}
