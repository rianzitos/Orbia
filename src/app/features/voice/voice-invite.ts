import { Component, DOCUMENT, computed, inject, input, resource } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideMic } from '@lucide/angular';
import { filter, interval } from 'rxjs';
import type { Community } from '../../core/models';
import { Avatar } from '../../shared/avatar';
import { Communities } from '../communities/communities';
import { Voice } from './voice';
import { whoIsIn } from './voice-rules';

const SHOWN = 4;

/** O convite para a sala na página da comunidade, com quem está conversando agora. */
@Component({
  selector: 'app-voice-invite',
  imports: [RouterLink, Avatar, LucideMic],
  template: `
    <a [routerLink]="['/c', community().slug, 'voz']">
      <span class="faces" aria-hidden="true">
        @for (person of people().slice(0, shown); track person.seat) {
          <app-avatar [person]="person" />
        } @empty {
          <span class="mic"><svg lucideMic></svg></span>
        }
      </span>
      <span class="min-w-0">
        <strong class="block">Sala de voz</strong>
        <span class="block text-sm text-soft">{{ text() }}</span>
      </span>
    </a>
  `,
  styles: `
    a {
      display: inline-flex;
      align-items: center;
      gap: 0.875rem;
      max-width: 100%;
      border-radius: 12px;
      line-height: 1.35;
    }
    a:hover strong {
      text-decoration: underline;
      text-underline-offset: 0.2em;
    }
    .faces {
      display: flex;
      flex: none;
    }
    app-avatar {
      width: 2.5rem;
      box-shadow: 0 0 0 3px var(--page);
    }
    app-avatar + app-avatar {
      margin-left: -0.875rem;
    }
    .mic {
      position: relative;
      display: grid;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
      color: var(--soft);
    }
    /* O anel aberto da marca: um convite. Separado, para o corte não pegar o microfone. */
    .mic::before {
      content: '';
      position: absolute;
      inset: 0;
      border: 2px solid var(--line);
      border-radius: 50%;
      mask: conic-gradient(from 72deg, transparent 26deg, #000 27deg);
    }
    .mic svg {
      width: 1.125rem;
      height: 1.125rem;
    }
  `,
})
export class VoiceInvite {
  private readonly voice = inject(Voice);
  private readonly communities = inject(Communities);
  private readonly document = inject(DOCUMENT);

  readonly community = input.required<Pick<Community, 'id' | 'slug'>>();

  protected readonly shown = SHOWN;
  private readonly isMember = computed(() => this.communities.roleIn(this.community().id) !== null);

  private readonly room = resource({
    params: () => (this.isMember() ? this.community().id : undefined),
    loader: ({ params: id }) => this.voice.room(id),
  });
  protected readonly people = computed(() =>
    this.room.hasValue() ? this.room.value().people : [],
  );
  protected readonly text = computed(() =>
    this.isMember()
      ? whoIsIn(this.people().map((person) => person.display_name))
      : 'Para quem participa há 3 dias ou mais',
  );

  constructor() {
    interval(30_000)
      .pipe(
        filter(() => this.isMember() && !this.document.hidden),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.room.reload());
  }
}
