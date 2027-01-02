import { Component, DOCUMENT, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideLogOut, LucideMic, LucideMicOff } from '@lucide/angular';
import { plural } from '../../shared/format';
import { VoiceCall } from './voice-call';

/** A sala continua enquanto a pessoa navega. Esta barra lembra disso e leva de volta. */
@Component({
  selector: 'app-voice-bar',
  imports: [RouterLink, LucideLogOut, LucideMic, LucideMicOff],
  template: `
    @if (call.place(); as place) {
      <aside aria-label="Sala de voz em andamento">
        <a [routerLink]="['/c', place.slug, 'voz']">
          <strong>{{ place.name }}</strong>
          <span class="text-soft">{{ summary() }}</span>
        </a>
        <button
          type="button"
          class="btn btn-bare btn-round"
          [attr.aria-label]="call.isMuted() ? 'Ligar microfone' : 'Desligar microfone'"
          (click)="call.toggleMute()"
        >
          @if (call.isMuted()) {
            <svg lucideMicOff aria-hidden="true"></svg>
          } @else {
            <svg lucideMic aria-hidden="true"></svg>
          }
        </button>
        <button
          type="button"
          class="btn btn-danger btn-round"
          aria-label="Sair da sala"
          (click)="leave()"
        >
          <svg lucideLogOut aria-hidden="true"></svg>
        </button>
      </aside>
    }
  `,
  styles: `
    aside {
      position: fixed;
      z-index: 30;
      bottom: max(0.75rem, env(safe-area-inset-bottom));
      left: 50%;
      translate: -50% 0;
      display: flex;
      align-items: center;
      gap: 0.375rem;
      width: min(26rem, calc(100vw - 1.5rem));
      padding: 0.375rem 0.375rem 0.375rem 1.375rem;
      border-radius: 999px;
      background: var(--panel);
      box-shadow:
        0 0 0 1px var(--line),
        0 18px 40px -12px rgb(11 15 25 / 0.45);
    }
    a {
      flex: 1;
      min-width: 0;
      display: grid;
      border-radius: 6px;
      font-size: var(--text-sm);
      line-height: 1.3;
    }
    a > * {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .btn-bare:hover:not(:disabled) {
      background: var(--line);
    }
  `,
})
export class VoiceBar {
  private readonly document = inject(DOCUMENT);
  protected readonly call = inject(VoiceCall);

  protected readonly summary = computed(() => {
    const talking = this.call.speakers().filter(({ isSpeaking, isMe }) => isSpeaking && !isMe);
    return talking.length > 0
      ? `${talking[0].person.display_name} está falando`
      : `Sala de voz, ${plural(this.call.speakers().length, 'pessoa')}`;
  });

  /** A barra some com o botão dentro. O foco vai para o conteúdo, e não para o nada. */
  protected leave(): void {
    this.call.leave();
    this.document.getElementById('conteudo')?.focus();
  }
}
