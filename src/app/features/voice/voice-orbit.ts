import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideLogOut, LucideMicOff, LucideUser } from '@lucide/angular';
import type { CommunityRole } from '../../core/models';
import { Avatar } from '../../shared/avatar';
import { CommunityGlyph } from '../../shared/community-glyph';
import type { CommunitySummary } from '../communities/communities';
import type { VoicePerson } from './voice';
import type { Speaker } from './voice-call';
import { canRemove, orbitAngles } from './voice-rules';

/**
 * As pessoas da sala em volta da comunidade. Você fica sempre embaixo; quando alguém chega ou
 * sai, todo mundo desliza pelo anel para abrir ou fechar o espaço.
 */
@Component({
  selector: 'app-voice-orbit',
  imports: [
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    RouterLink,
    Avatar,
    CommunityGlyph,
    LucideLogOut,
    LucideMicOff,
    LucideUser,
  ],
  template: `
    <div class="path"></div>
    <app-community-glyph
      class="center"
      [slug]="community().slug"
      [color]="community().color"
      [icon]="community().icon_path"
      [weight]="2.2"
    />
    <ul aria-label="Quem está na sala">
      @for (speaker of speakers(); track speaker.person.seat; let index = $index) {
        <li
          [style.--angle]="angles()[index] + 'deg'"
          [class.me]="speaker.isMe"
          [class.speaking]="speaker.isSpeaking"
          [class.away]="speaker.state !== 'connected'"
        >
          <button type="button" [cdkMenuTriggerFor]="menu">
            <span class="face">
              <app-avatar [person]="speaker.person" />
              @if (speaker.isMuted) {
                <span class="muted"><svg lucideMicOff aria-hidden="true"></svg></span>
              }
            </span>
            <span class="name">{{ speaker.isMe ? 'Você' : speaker.person.display_name }}</span>
            @switch (speaker.state) {
              @case ('connecting') {
                <span class="note">conectando</span>
              }
              @case ('failed') {
                <span class="note">sem ligação</span>
              }
            }
            @if (speaker.isMuted) {
              <span class="sr-only">, microfone desligado</span>
            } @else if (speaker.isSpeaking) {
              <span class="sr-only">, falando</span>
            }
          </button>

          <ng-template #menu>
            <div class="menu mt-2" cdkMenu>
              <a cdkMenuItem class="menu-item" [routerLink]="['/u', speaker.person.username]">
                <svg lucideUser aria-hidden="true"></svg> Ver perfil
              </a>
              @if (!speaker.isMe && canRemove(myRole(), speaker.person.role)) {
                <button
                  type="button"
                  cdkMenuItem
                  class="menu-item"
                  (cdkMenuItemTriggered)="removed.emit(speaker.person)"
                >
                  <svg lucideLogOut aria-hidden="true"></svg> Tirar da sala
                </button>
              }
            </div>
          </ng-template>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      --radius: 35cqi;
      --face: 3.25rem;
      display: grid;
      place-items: center;
      position: relative;
      aspect-ratio: 1;
      container-type: inline-size;
    }
    /* O anel aberto da marca. A abertura fica em cima, longe de você. */
    .path {
      position: absolute;
      width: calc(var(--radius) * 2);
      aspect-ratio: 1;
      border: 2px solid var(--line);
      border-radius: 50%;
      mask: conic-gradient(from 20deg, transparent 32deg, #000 33deg);
    }
    .center {
      width: 20cqi;
    }

    ul {
      position: absolute;
      inset: 0;
    }
    li {
      position: absolute;
      top: 50%;
      left: 50%;
      width: 5.5rem;
      margin: calc(var(--face) / -2) 0 0 -2.75rem;
      transform: rotate(var(--angle)) translateX(var(--radius)) rotate(calc(var(--angle) * -1));
      transition: --angle 620ms var(--ease-orbit);
      animation: arrive 420ms var(--ease-orbit);
    }
    @keyframes arrive {
      from {
        opacity: 0;
        scale: 0.6;
      }
    }

    li > button {
      display: grid;
      justify-items: center;
      width: 100%;
      border-radius: 12px;
      line-height: 1.25;
    }
    .face {
      --voice: var(--violet);
      position: relative;
      display: grid;
      width: var(--face);
      height: var(--face);
      margin-bottom: 0.375rem;
      border-radius: 50%;
      background: var(--page); /* a linha do anel não aparece atrás de uma foto apagada */
      box-shadow:
        0 0 0 4px var(--page),
        0 0 0 4px transparent;
      transition: box-shadow 140ms;
    }
    .me .face {
      --voice: var(--signal);
    }
    .speaking .face {
      box-shadow:
        0 0 0 4px var(--page),
        0 0 0 8px var(--voice);
    }
    app-avatar {
      width: 100%;
    }
    .away app-avatar {
      opacity: 0.45;
    }
    .muted {
      position: absolute;
      right: -0.25rem;
      bottom: -0.25rem;
      display: grid;
      place-items: center;
      width: 1.5rem;
      height: 1.5rem;
      border-radius: 50%;
      background: var(--ink);
      color: var(--page);
      box-shadow: 0 0 0 2px var(--page);
    }
    .muted svg {
      width: 0.875rem;
      height: 0.875rem;
    }
    .name {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding-inline: 0.25rem;
      background: var(--page);
      font-size: var(--text-xs);
      font-weight: 600;
    }
    .note {
      background: var(--page);
      font-size: 0.75rem;
      color: var(--soft);
    }

    @container (min-width: 24rem) {
      li {
        --face: 4rem;
        width: 7rem;
        margin-left: -3.5rem;
      }
      .name {
        font-size: var(--text-sm);
      }
    }
  `,
})
export class VoiceOrbit {
  readonly community = input.required<CommunitySummary>();
  readonly speakers = input.required<readonly Speaker[]>();
  readonly myRole = input<CommunityRole | null>(null);
  readonly removed = output<VoicePerson>();

  protected readonly canRemove = canRemove;
  protected readonly angles = computed(() =>
    orbitAngles(
      this.speakers().length,
      this.speakers().findIndex((speaker) => speaker.isMe),
    ),
  );
}
