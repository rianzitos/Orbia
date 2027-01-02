import { Component, DestroyRef, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet, isActive } from '@angular/router';
import { Images } from '../core/images';
import { Session } from '../core/session';
import { Communities } from '../features/communities/communities';
import { CommunityBanner } from '../shared/community-banner';
import { COMMUNITY_COLORS, communityColor } from '../shared/community-colors';
import { CommunityGlyph } from '../shared/community-glyph';
import { plural } from '../shared/format';
import { Dial, type DialItem } from './dial';
import { OrbitContext } from './orbit-context';
import { SiteFooter } from './site-footer';

/** Páginas com o disco: feed, comunidade, publicação, explorar e busca. */
@Component({
  selector: 'app-orbit-layout',
  imports: [RouterOutlet, RouterLink, Dial, CommunityBanner, CommunityGlyph, SiteFooter],
  template: `
    <app-dial [items]="items()" [activeKey]="activeKey()" [style.--disc]="disc()">
      <!-- Ao lado do conteúdo, o disco fica só com a cor, e o banner vai para cima do título. -->
      @if (context.current(); as community) {
        <app-community-banner
          backdrop
          class="backdrop"
          [slug]="community.slug"
          [color]="community.color"
          [image]="community.banner_path && images.url('community-images', community.banner_path)"
          [members]="community.member_count"
          [mine]="communities.roleIn(community.id) !== null"
          [captioned]="true"
        />
      }
      @if (context.current(); as community) {
        <div class="center" [class.over-photo]="community.banner_path">
          <app-community-glyph
            class="big"
            [slug]="community.slug"
            [icon]="community.icon_path"
            [weight]="2.2"
          />
          <p class="count">{{ members(community.member_count) }}</p>
        </div>
      } @else {
        <div class="center">
          <p class="phrase">Encontre sua órbita.</p>
          @if (!session.isSignedIn()) {
            <a routerLink="/cadastro" class="btn invite">Criar conta</a>
          }
        </div>
      }
    </app-dial>

    <main id="conteudo" tabindex="-1">
      <router-outlet />
    </main>
    <footer>
      <app-site-footer />
    </footer>
  `,
  styles: `
    main,
    footer {
      max-width: 46rem;
      margin-inline: auto;
      padding: 1.5rem 1.25rem 3rem;
    }
    main {
      /* O rodapé começa fora da tela: ele não pula enquanto a página carrega. */
      min-height: 100dvh;
      outline: none;
    }
    footer {
      padding-bottom: 6rem;
    }

    .center {
      display: grid;
      gap: 0.75rem;
      justify-items: inherit;
    }
    .phrase {
      font-family: var(--font-display);
      font-weight: 800;
      font-size: 1.625rem;
      line-height: 1.04;
      letter-spacing: -0.03em;
      max-width: 11ch;
    }
    .big {
      width: 4rem;
      margin-inline: auto;
      color: #fff;
    }
    /* A parte do disco que aparece na tela. */
    .backdrop {
      position: absolute;
      bottom: 0;
      left: 50%;
      translate: -50%;
      width: min(100vw, 42rem);
      height: var(--visible);
    }
    /* Branco sobre o violeta da marca só é legível em texto grande. */
    .count {
      font-weight: 700;
      font-size: var(--text-lg);
      line-height: 1.2;
    }
    .invite {
      min-height: 2.5rem;
      background: #fff;
      color: #3a3cb8;
    }

    /* Com uma foto atrás, o símbolo e o texto levam junto a cor do disco, para ler bem em
       cima de qualquer imagem. */
    @media (max-width: 67.99rem) {
      .over-photo {
        gap: 0.375rem;
      }
      .over-photo .big {
        width: 4.25rem;
        padding: 0.1875rem;
        border-radius: 50%;
        background: var(--disc);
      }
      .over-photo .big:not(.picture) {
        padding: 0.75rem;
      }
      .over-photo .count {
        padding: 0.1875rem 0.75rem;
        border-radius: 999px;
        background: var(--disc);
        font-size: var(--text-base);
      }
    }

    @media (min-width: 68rem) {
      main,
      footer {
        /* Mesma conta do dial.css: onde o disco e os nomes terminam. */
        --visible: calc(clamp(18rem, 47vh, 31rem) * 0.62);
        margin-left: calc(var(--visible) + 13.5rem);
        margin-right: 2rem;
      }
      main {
        padding-top: 2.5rem;
      }
      .center {
        gap: 1.25rem;
        justify-items: start;
      }
      .phrase {
        font-size: 2.25rem;
        max-width: 6ch;
      }
      .big {
        width: 7.5rem;
        margin-inline: 0;
      }
      .backdrop {
        display: none;
      }
    }
  `,
})
export class OrbitLayout {
  protected readonly session = inject(Session);
  protected readonly context = inject(OrbitContext);
  protected readonly communities = inject(Communities);
  protected readonly images = inject(Images);

  private readonly isExploring = isActive('/comunidades', inject(Router));

  protected readonly activeKey = computed(
    () => this.context.current()?.slug ?? (this.isExploring() ? 'explore' : 'all'),
  );

  /** Dentro de uma comunidade, o disco troca o violeta da marca pela cor dela. */
  protected readonly disc = computed(() => {
    const current = this.context.current();
    return current && COMMUNITY_COLORS[communityColor(current.slug, current.color)].deep;
  });

  protected readonly items = computed<DialItem[]>(() => {
    const mine = this.communities.mine().map((membership) => membership.community);
    // Quem ainda não participa de nada vê as mais movimentadas, para ter por onde começar.
    const shown = mine.length > 0 ? mine : this.communities.popular();
    const current = this.context.current();
    const isMissing = current && !shown.some((community) => community.slug === current.slug);

    return [
      { key: 'all', label: 'Todas', link: '/', kind: 'all' },
      ...(isMissing ? [current, ...shown] : shown).map((community): DialItem => ({
        key: community.slug,
        label: community.name,
        link: `/c/${community.slug}`,
        kind: 'community',
        color: community.color,
        icon: community.icon_path,
      })),
      { key: 'explore', label: 'Explorar', link: '/comunidades', kind: 'explore' },
    ];
  });

  constructor() {
    // As páginas sem disco não sabem dele: quem apaga, ao sair para uma delas, é este layout.
    inject(DestroyRef).onDestroy(() => this.context.current.set(null));
  }

  protected members(count: number): string {
    return plural(count, 'participante');
  }
}
