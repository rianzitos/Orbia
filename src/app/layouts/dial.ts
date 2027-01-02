import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideCompass } from '@lucide/angular';
import type { CommunityColor } from '../core/models';
import { BrandMark } from '../shared/brand-mark';
import { CommunityGlyph } from '../shared/community-glyph';

export interface DialItem {
  key: string;
  label: string;
  link: string;
  kind: 'all' | 'community' | 'explore';
  /** Só das comunidades. */
  color?: CommunityColor | null;
  icon?: string | null;
}

/** Distância entre dois símbolos vizinhos no aro, em pixels, para o arraste acompanhar o dedo. */
const SPACING = 58;
/** Quantos símbolos aparecem para cada lado do selecionado. */
const REACH = 5;

/**
 * O disco: comunidades presas ao aro de um círculo que sangra para fora da tela.
 * Escolher uma gira o disco até ela.
 *
 * Tudo se resume a um número, `position`: qual item está no centro. O CSS transforma
 * a distância de cada item até ele num ângulo. Como é um círculo, depois do último vem
 * o primeiro: `position` pode passar de `items.length` ou ficar negativo sem problema.
 */
@Component({
  selector: 'app-dial',
  imports: [RouterLink, CommunityGlyph, BrandMark, LucideCompass],
  host: {
    '[class.dragging]': 'isDragging()',
    '(wheel)': 'onWheel($event)',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerEnd($event)',
    '(pointercancel)': 'onPointerEnd($event)',
  },
  template: `
    <div class="disc"><ng-content select="[backdrop]" /></div>
    <aside class="core" aria-label="Resumo"><ng-content /></aside>

    <nav aria-label="Comunidades">
      <ul>
        @for (item of placed(); track item.id; let index = $index) {
          <li
            animate.enter="arriving"
            [style.--offset]="item.offset"
            [class.active]="item.key === activeKey()"
            [class.hidden-side]="item.isHidden"
          >
            <a
              [routerLink]="item.link"
              [attr.aria-current]="item.key === activeKey() ? 'page' : null"
              draggable="false"
              (focus)="turnToItem(index)"
              (click)="onSelect($event, index)"
              (keydown)="onKeydown($event)"
            >
              <span class="bead">
                @switch (item.kind) {
                  @case ('all') {
                    <app-brand-mark />
                  }
                  @case ('explore') {
                    <svg lucideCompass class="size-6" aria-hidden="true"></svg>
                  }
                  @default {
                    <app-community-glyph
                      [slug]="item.key"
                      [color]="item.color ?? null"
                      [icon]="item.icon ?? null"
                    />
                  }
                }
              </span>
              <span class="label">{{ item.label }}</span>
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
  styleUrl: './dial.css',
})
export class Dial {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly items = input.required<DialItem[]>();
  readonly activeKey = input.required<string>();

  private readonly activeIndex = computed(() =>
    Math.max(
      0,
      this.items().findIndex((item) => item.key === this.activeKey()),
    ),
  );

  // Segue o item ativo, mas a pessoa pode girar por conta própria. É isso que o
  // linkedSignal faz: um signal editável que volta ao valor calculado quando a origem muda.
  private readonly position = linkedSignal<{ index: number; count: number }, number>({
    source: () => ({ index: this.activeIndex(), count: this.items().length }),
    computation: ({ index, count }, previous) =>
      previous?.source.count === count ? nearestTurn(previous.value, index, count) : index,
  });

  protected readonly placed = computed(() => {
    const count = this.items().length;
    return this.items().map((item, index) => {
      const lap = Math.round((this.position() - index) / count);
      const offset = index + lap * count - this.position();
      return {
        ...item,
        // Ao passar do fim para o começo do aro, a volta muda e o Angular cria um elemento
        // novo no lugar certo, em vez de arrastar o antigo atravessando a tela.
        id: `${item.key}/${lap}`,
        offset,
        isHidden: Math.abs(offset) > REACH + 0.5,
      };
    });
  });

  protected readonly isDragging = signal(false);
  private drag: { id: number; start: number; from: number; vertical: boolean } | null = null;
  private suppressClick = false;

  protected onSelect(event: Event, index: number): void {
    if (this.suppressClick) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    this.turnToItem(index);
  }

  /** Gira pelo caminho mais curto. */
  protected turnToItem(index: number): void {
    this.position.update((position) => nearestTurn(position, index, this.items().length));
  }

  protected onKeydown(event: KeyboardEvent): void {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    const links = [...this.host.querySelectorAll<HTMLElement>('nav a')];
    const next = links.indexOf(event.currentTarget as HTMLElement) + step;
    links.at(next % links.length)?.focus();
  }

  protected onWheel(event: WheelEvent): void {
    // Cabe tudo na tela: a roda do mouse continua rolando a página.
    if (this.items().length <= REACH * 2 + 1) {
      return;
    }
    event.preventDefault();
    this.position.update((position) => position + event.deltaY / 220);
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => this.settle(), 160);
  }
  private settleTimer?: ReturnType<typeof setTimeout>;

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    // Na tela larga o aro é vertical; no celular ele vira para baixo e o gesto é lateral.
    const vertical = getComputedStyle(this.host).getPropertyValue('--vertical').trim() === '1';
    this.drag = {
      id: event.pointerId,
      start: vertical ? event.clientY : event.clientX,
      from: this.position(),
      vertical,
    };
    this.suppressClick = false;
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.drag?.id !== event.pointerId) {
      return;
    }
    const delta = (this.drag.vertical ? event.clientY : event.clientX) - this.drag.start;
    if (!this.isDragging() && Math.abs(delta) > 6) {
      this.isDragging.set(true);
      this.suppressClick = true;
      this.host.setPointerCapture(event.pointerId);
    }
    if (this.isDragging()) {
      this.position.set(this.drag.from - delta / SPACING);
    }
  }

  protected onPointerEnd(event: PointerEvent): void {
    if (this.drag?.id !== event.pointerId) {
      return;
    }
    this.drag = null;
    if (this.isDragging()) {
      this.isDragging.set(false);
      this.settle();
      // O clique que vem logo após soltar não conta como escolha.
      setTimeout(() => (this.suppressClick = false));
    }
  }

  private settle(): void {
    this.position.update(Math.round);
  }
}

/** A posição equivalente a `index` que exige girar menos a partir de `from`. */
export function nearestTurn(from: number, index: number, count: number): number {
  return index + Math.round((from - index) / count) * count;
}
