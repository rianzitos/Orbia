import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet, isActive } from '@angular/router';
import { Session } from '../core/session';
import { Communities } from '../features/communities/communities';
import { CommunityGlyph } from '../shared/community-glyph';
import { plural } from '../shared/format';
import { Dial, type DialItem } from './dial';
import { OrbitContext } from './orbit-context';

/** Páginas com o disco: feed, comunidade, publicação, explorar e busca. */
@Component({
  selector: 'app-orbit-layout',
  imports: [RouterOutlet, RouterLink, Dial, CommunityGlyph],
  template: `
    <app-dial [items]="items()" [activeKey]="activeKey()">
      @if (context.current(); as community) {
        <div class="center">
          <app-community-glyph class="big" [slug]="community.slug" [weight]="2.2" />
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
  `,
  styles: `
    main {
      max-width: 46rem;
      margin-inline: auto;
      padding: 1.5rem 1.25rem 6rem;
      outline: none;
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

    @media (min-width: 68rem) {
      main {
        /* Mesma conta do dial.css: onde o disco e os nomes terminam. */
        --visible: calc(clamp(18rem, 47vh, 31rem) * 0.62);
        margin-left: calc(var(--visible) + 13.5rem);
        margin-right: 2rem;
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
    }
  `,
})
export class OrbitLayout {
  protected readonly session = inject(Session);
  protected readonly context = inject(OrbitContext);
  private readonly communities = inject(Communities);

  private readonly isExploring = isActive('/comunidades', inject(Router));

  protected readonly activeKey = computed(
    () => this.context.current()?.slug ?? (this.isExploring() ? 'explore' : 'all'),
  );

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
      })),
      { key: 'explore', label: 'Explorar', link: '/comunidades', kind: 'explore' },
    ];
  });

  protected members(count: number): string {
    return plural(count, 'participante');
  }
}
