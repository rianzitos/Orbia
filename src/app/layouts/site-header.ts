import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LucideLogOut,
  LucideMoon,
  LucidePenLine,
  LucideScrollText,
  LucideSearch,
  LucideSettings,
  LucideSun,
  LucideUser,
} from '@lucide/angular';
import { Session } from '../core/session';
import { Theme } from '../core/theme';
import { NotificationBell } from '../features/notifications/notification-bell';
import { Avatar } from '../shared/avatar';
import { BrandMark } from '../shared/brand-mark';
import { Toasts } from '../shared/toasts';
import { OrbitContext } from './orbit-context';

@Component({
  selector: 'app-site-header',
  imports: [
    RouterLink,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    Avatar,
    BrandMark,
    NotificationBell,
    LucideLogOut,
    LucideMoon,
    LucidePenLine,
    LucideScrollText,
    LucideSearch,
    LucideSettings,
    LucideSun,
    LucideUser,
  ],
  template: `
    <header>
      <a routerLink="/" class="brand" aria-label="ORBIA, página inicial">
        <app-brand-mark />
        <span class="word" aria-hidden="true">ORBIA</span>
      </a>

      <form role="search" (submit)="search($event, box.value)">
        <svg lucideSearch aria-hidden="true"></svg>
        <input
          #box
          type="search"
          name="q"
          placeholder="Buscar"
          aria-label="Buscar comunidades e publicações"
          autocomplete="off"
          maxlength="80"
        />
      </form>

      <div class="actions">
        <button
          type="button"
          class="theme btn btn-bare btn-round"
          [class.in-menu]="session.isSignedIn()"
          [attr.aria-label]="themeLabel()"
          (click)="theme.toggle()"
        >
          @if (theme.current() === 'dark') {
            <svg lucideSun aria-hidden="true"></svg>
          } @else {
            <svg lucideMoon aria-hidden="true"></svg>
          }
        </button>

        @if (session.isSignedIn()) {
          <app-notification-bell />
          <a
            routerLink="/publicar"
            aria-label="Publicar"
            [queryParams]="publishParams()"
            class="btn btn-action publish"
          >
            <svg lucidePenLine aria-hidden="true"></svg>
            <span>Publicar</span>
          </a>
          <button
            type="button"
            class="account"
            [cdkMenuTriggerFor]="accountMenu"
            aria-label="Sua conta"
          >
            @if (session.profile(); as profile) {
              <app-avatar [person]="profile" />
            } @else {
              <span class="placeholder"></span>
            }
          </button>
        } @else {
          <a routerLink="/entrar" class="btn btn-action">Entrar</a>
        }
      </div>
    </header>

    <ng-template #accountMenu>
      <div class="menu mt-2" cdkMenu>
        @if (session.profile(); as profile) {
          <a cdkMenuItem class="menu-item" [routerLink]="['/u', profile.username]">
            <svg lucideUser aria-hidden="true"></svg> {{ profile.display_name }}
          </a>
        }
        <a cdkMenuItem class="menu-item" routerLink="/conta">
          <svg lucideSettings aria-hidden="true"></svg> Editar perfil
        </a>
        <a cdkMenuItem class="menu-item" routerLink="/regras">
          <svg lucideScrollText aria-hidden="true"></svg> Regras
        </a>
        @if (isNarrow()) {
          <button
            type="button"
            cdkMenuItem
            class="menu-item"
            (cdkMenuItemTriggered)="theme.toggle()"
          >
            @if (theme.current() === 'dark') {
              <svg lucideSun aria-hidden="true"></svg>
            } @else {
              <svg lucideMoon aria-hidden="true"></svg>
            }
            {{ themeLabel() }}
          </button>
        }
        <button type="button" cdkMenuItem class="menu-item" (cdkMenuItemTriggered)="leave()">
          <svg lucideLogOut aria-hidden="true"></svg> Sair
        </button>
      </div>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      position: sticky;
      top: 0;
      z-index: 20;
      background: var(--page);
    }
    header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      height: 4rem;
      padding: 0 1rem;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      border-radius: 6px;
    }
    .word {
      display: none;
      font-family: var(--font-display);
      font-weight: 800;
      font-size: 1.1875rem;
      letter-spacing: 0.16em;
    }

    form {
      flex: 1;
      position: relative;
      max-width: 26rem;
      margin-left: 0.25rem;
    }
    form svg {
      position: absolute;
      left: 0.875rem;
      top: 50%;
      width: 1.125rem;
      height: 1.125rem;
      translate: 0 -50%;
      color: var(--soft);
      pointer-events: none;
    }
    form input {
      width: 100%;
      height: 2.75rem;
      padding: 0 0.75rem 0 2.625rem;
      border-radius: 999px;
      background: var(--panel);
      font-size: var(--text-base);
    }
    form input::placeholder {
      color: var(--soft);
      opacity: 1;
    }

    .actions {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      margin-left: auto;
    }
    .publish span {
      display: none;
    }
    .publish {
      width: 2.75rem;
      padding: 0;
    }
    .account {
      display: grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      border-radius: 50%;
    }
    .placeholder {
      width: 2rem;
      height: 2rem;
      border-radius: 50%;
      background: var(--panel);
    }

    /* Com o sininho, o tema vai para o menu da conta: a busca precisa do lugar. */
    @media (max-width: 39.99rem) {
      .theme.in-menu {
        display: none;
      }
    }
    /* Nos celulares mais estreitos, "Buscar" só cabe inteiro com menos respiro. */
    @media (max-width: 22.49rem) {
      form svg {
        left: 0.625rem;
      }
      form input {
        padding: 0 0.375rem 0 2.125rem;
      }
      form input::-webkit-search-cancel-button {
        display: none;
      }
    }
    @media (min-width: 40rem) {
      .word {
        display: block;
      }
      .publish {
        width: auto;
        padding: 0 1.25rem;
      }
      .publish span {
        display: inline;
      }
      form {
        margin-left: 1.5rem;
      }
    }
    @media (min-width: 68rem) {
      header {
        height: 4.5rem;
        padding: 0 2rem 0 1.75rem;
        gap: 0.75rem;
      }
      form {
        /* Alinha a busca com a coluna do conteúdo. */
        position: absolute;
        left: calc(clamp(18rem, 47vh, 31rem) * 0.62 + 13.5rem);
        width: 22rem;
        margin: 0;
      }
    }
  `,
})
export class SiteHeader {
  protected readonly session = inject(Session);
  protected readonly theme = inject(Theme);
  private readonly context = inject(OrbitContext);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  protected readonly themeLabel = computed(() =>
    this.theme.current() === 'dark' ? 'Usar tema claro' : 'Usar tema escuro',
  );

  /** Dentro de uma comunidade, "Publicar" já abre com ela escolhida. */
  protected readonly publishParams = computed(() => {
    const slug = this.context.current()?.slug;
    return slug ? { em: slug } : {};
  });

  /** Perguntado cada vez que o menu abre, então acompanha quem gira o celular. */
  protected isNarrow(): boolean {
    return matchMedia('(max-width: 39.99rem)').matches;
  }

  protected search(event: Event, text: string): void {
    event.preventDefault();
    const q = text.trim();
    if (q) {
      void this.router.navigate(['/busca'], { queryParams: { q } });
    }
  }

  protected async leave(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/');
    this.toasts.ok('Você saiu da conta.');
  }
}
