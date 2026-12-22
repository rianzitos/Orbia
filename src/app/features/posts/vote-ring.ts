import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';
import { LucideChevronDown, LucideChevronUp } from '@lucide/angular';
import type { FeedPost, Vote, VoteTally } from '../../core/models';
import { Session } from '../../core/session';
import { plural } from '../../shared/format';
import { arcPath } from '../../shared/orbit-math';
import { Toasts } from '../../shared/toasts';
import { Posts, applyVote } from './posts';

/** O anel vai de 24° a 354°: a abertura fica à direita, como na marca. */
const SWEEP = 330;
const TRACK = arcPath(28, 28, 24, 24, 24 + SWEEP);

/**
 * Voto em forma de anel aberto. O trecho aceso é a proporção de votos a favor; no meio,
 * o saldo. O arco e o ponto ficam cianos quando o voto a favor é seu.
 */
@Component({
  selector: 'app-vote-ring',
  imports: [LucideChevronUp, LucideChevronDown],
  host: { role: 'group', 'aria-label': 'Votos' },
  template: `
    <button
      type="button"
      aria-label="Votar a favor"
      [attr.aria-pressed]="tally().mine === 1"
      (click)="vote(1)"
    >
      <svg lucideChevronUp strokeWidth="2.75" aria-hidden="true"></svg>
    </button>

    <div class="gauge" [class.up]="tally().mine === 1" [class.down]="tally().mine === -1">
      <svg
        viewBox="0 0 56 56"
        fill="none"
        stroke-width="4"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path class="track" [attr.d]="track" />
        @if (total() > 0) {
          <path
            class="share"
            [attr.d]="track"
            pathLength="100"
            stroke-dasharray="100"
            [style.stroke-dashoffset]="-100 * (1 - share())"
            [style.opacity]="share() > 0 ? 1 : 0"
          />
          <g class="needle" [style.rotate]="needle()">
            <circle cx="52" cy="28" r="4.5" />
          </g>
        }
      </svg>
      <span class="score" aria-live="polite">
        <span aria-hidden="true">{{ balance() }}</span>
        <span class="sr-only">{{ description() }}</span>
      </span>
    </div>

    <button
      type="button"
      aria-label="Votar contra"
      [attr.aria-pressed]="tally().mine === -1"
      (click)="vote(-1)"
    >
      <svg lucideChevronDown strokeWidth="2.75" aria-hidden="true"></svg>
    </button>
  `,
  styleUrl: './vote-ring.css',
})
export class VoteRing {
  private readonly posts = inject(Posts);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  readonly post = input.required<Pick<FeedPost, 'id' | 'up_count' | 'down_count' | 'my_vote'>>();

  // Começa com o que veio do banco, mas muda na hora do clique.
  protected readonly tally = linkedSignal<VoteTally>(() => ({
    up: this.post().up_count,
    down: this.post().down_count,
    mine: this.post().my_vote as Vote,
  }));

  protected readonly track = TRACK;
  protected readonly total = computed(() => this.tally().up + this.tally().down);
  protected readonly balance = computed(() => this.tally().up - this.tally().down);
  protected readonly share = computed(() => (this.total() ? this.tally().up / this.total() : 0));
  protected readonly needle = computed(() => `${24 + SWEEP * (1 - this.share())}deg`);
  protected readonly description = computed(
    () =>
      `Saldo ${this.balance()}: ${plural(this.tally().up, 'voto')} a favor, ${this.tally().down} contra`,
  );

  private turn = 0;

  protected async vote(choice: 1 | -1): Promise<void> {
    if (!this.session.isSignedIn()) {
      await this.router.navigate(['/entrar'], { queryParams: { voltar: this.router.url } });
      return;
    }

    // Atualização otimista: a tela responde já e, se o servidor recusar, volta atrás.
    const before = this.tally();
    const next: Vote = before.mine === choice ? 0 : choice;
    this.tally.set(applyVote(before, next));

    // Clicou de novo antes da resposta? Só a última resposta pode mexer na tela.
    const turn = ++this.turn;
    try {
      const official = await this.posts.vote(this.post().id, next);
      if (turn === this.turn) {
        this.tally.set(official);
      }
    } catch (error) {
      if (turn === this.turn) {
        this.tally.set(before);
      }
      this.toasts.error(error);
    }
  }
}
