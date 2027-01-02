import { Component, computed, input, signal } from '@angular/core';
import type { CommunityColor } from '../core/models';
import { COMMUNITY_COLORS, communityColor } from './community-colors';
import { SCENE, SCENE_ORBITS, communityGlyph, communityScene } from './orbit-math';

/** Quantas vezes o símbolo (desenhado num quadro de 40) fica maior no banner. */
const ZOOM = 8;
/** Metade da largura reservada para o texto do disco. */
const CAPTION = 115;

/**
 * O banner de uma comunidade: a imagem que a moderação enviou ou, sem ela, um desenho. Nele,
 * o símbolo aparece de perto e cada participante é um ponto em volta. O seu é o ciano.
 */
@Component({
  selector: 'app-community-banner',
  host: {
    'aria-hidden': 'true',
    '[class.photo]': 'photo() !== null',
    '[style.--deep]': 'colors().deep',
    '[style.--mid]': 'colors().mid',
    '[style.--light]': 'colors().light',
    '[style.--sun]': 'colors().sun',
  },
  template: `
    @if (photo(); as url) {
      <img [src]="url" alt="" (error)="broken.set(url)" />
    } @else {
      <svg
        [attr.viewBox]="frame"
        preserveAspectRatio="xMidYMid slice"
        [style.--x.px]="scene().center.x"
        [style.--y.px]="scene().center.y"
      >
        @for (radius of orbits; track radius) {
          <circle
            class="band"
            [attr.cx]="scene().center.x"
            [attr.cy]="scene().center.y"
            [attr.r]="radius"
            [style.--blend.%]="($index + 1) * 20"
          />
        }
        <g class="symbol">
          <g [attr.transform]="closeUp()">
            @for (arc of glyph().arcs; track $index) {
              <path [attr.d]="arc" [class.second]="$index === 1" />
            }
            <circle class="sun" [attr.cx]="glyph().dot.x" [attr.cy]="glyph().dot.y" r="3.4" />
          </g>
        </g>
        <g class="people">
          @for (seat of others(); track $index) {
            <circle class="sun" [attr.cx]="seat.x" [attr.cy]="seat.y" r="5" />
          }
        </g>
        @if (mine()) {
          <circle class="me" [attr.cx]="scene().mySeat.x" [attr.cy]="scene().mySeat.y" r="9" />
        }
      </svg>
    }
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      overflow: hidden;
      background: var(--deep);
    }
    img,
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    img {
      object-fit: cover;
    }

    .band {
      fill: color-mix(in oklab, var(--mid) var(--blend), var(--deep));
    }
    path {
      fill: none;
      stroke: var(--light);
      stroke-width: 3.1;
      stroke-linecap: round;
    }
    .second {
      stroke: var(--sun);
    }
    .sun {
      fill: var(--sun);
    }
    .me {
      fill: var(--signal);
      stroke: var(--deep);
      stroke-width: 3;
    }

    /* Ao abrir, tudo gira um pouco até entrar em órbita. Uma vez só. */
    .symbol,
    .people,
    .me {
      transform-origin: var(--x) var(--y);
      animation: settle 1100ms var(--ease-orbit);
    }
    .symbol {
      --from: -110deg;
    }
    .people {
      --from: -16deg;
    }
    .me {
      --from: 34deg;
    }
    @keyframes settle {
      from {
        rotate: var(--from);
      }
    }
  `,
})
export class CommunityBanner {
  readonly slug = input.required<string>();
  readonly color = input<CommunityColor | null>(null);
  /** Endereço da imagem enviada. */
  readonly image = input<string | null>(null);
  readonly members = input(0);
  /** Quem está vendo participa? */
  readonly mine = input(false);
  /** Tem texto por cima, no meio? Então nenhum ponto fica ali. */
  readonly captioned = input(false);

  protected readonly frame = `0 0 ${SCENE.width} ${SCENE.height}`;
  protected readonly orbits = SCENE_ORBITS;
  protected readonly colors = computed(
    () => COMMUNITY_COLORS[communityColor(this.slug(), this.color())],
  );
  protected readonly glyph = computed(() => communityGlyph(this.slug()));
  protected readonly scene = computed(() => communityScene(this.slug()));
  protected readonly closeUp = computed(() => {
    const { x, y } = this.scene().center;
    return `translate(${x - 20 * ZOOM} ${y - 20 * ZOOM}) scale(${ZOOM})`;
  });
  protected readonly others = computed(() => {
    const count = Math.max(this.members() - (this.mine() ? 1 : 0), 0);
    return this.scene()
      .seats.slice(0, count)
      .filter((seat) => !this.captioned() || Math.abs(seat.x - SCENE.width / 2) > CAPTION);
  });

  // Se a imagem sumiu do servidor, o desenho entra no lugar.
  protected readonly broken = signal('');
  protected readonly photo = computed(() => {
    const url = this.image();
    return url && url !== this.broken() ? url : null;
  });
}
