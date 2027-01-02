import {
  Component,
  DOCUMENT,
  type ElementRef,
  computed,
  effect,
  inject,
  input,
  resource,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideLogOut, LucideMic, LucideMicOff } from '@lucide/angular';
import { filter, interval } from 'rxjs';
import { toAppError } from '../../core/errors';
import { PageTitle } from '../../core/page-title';
import { Confirm } from '../../shared/confirm';
import { longDate } from '../../shared/format';
import { Loader } from '../../shared/loader';
import { MarkdownText } from '../../shared/markdown-text';
import { Notice } from '../../shared/notice';
import { Toasts } from '../../shared/toasts';
import { Communities } from '../communities/communities';
import { JoinButton } from '../communities/join-button';
import { RuleMark } from '../rules/rule-mark';
import { RULES } from '../rules/rules';
import { MAX_VOICES, Voice, type VoicePerson } from './voice';
import { type Speaker, VoiceCall } from './voice-call';
import { VoiceOrbit } from './voice-orbit';
import { whoIsIn } from './voice-rules';

const nameList = new Intl.ListFormat('pt-BR');

/** As regras do site que mais pesam numa conversa por voz. */
const SPOKEN_RULES = RULES.filter(({ id }) => ['respeito', 'odio', 'privacidade'].includes(id));

/** A porta da sala e, depois de entrar, a própria sala. */
@Component({
  selector: 'app-voice-page',
  imports: [
    RouterLink,
    JoinButton,
    Loader,
    MarkdownText,
    Notice,
    RuleMark,
    VoiceOrbit,
    LucideLogOut,
    LucideMic,
    LucideMicOff,
  ],
  template: `
    <div class="page">
      @if (community.error()) {
        <app-notice heading="Não deu para abrir esta comunidade" [text]="problem()">
          <a routerLink="/comunidades" class="btn btn-line">Explorar comunidades</a>
        </app-notice>
      } @else if (community.value(); as data) {
        <header>
          <h1 #heading tabindex="-1" class="text-2xl">Sala de voz</h1>
          <p class="mt-2">
            <a class="link" [routerLink]="['/c', data.slug]">{{ data.name }}</a>
          </p>
        </header>

        @if (isInside()) {
          <section #inside tabindex="-1" class="room" aria-label="Você está na sala">
            <app-voice-orbit
              [community]="data"
              [speakers]="call.speakers()"
              [myRole]="myRole()"
              (removed)="remove($event)"
            />
            <p class="text-center text-soft">
              @if (call.speakers().length === 1) {
                Só você por enquanto. Quem participa da comunidade vê que tem gente na sala.
              } @else {
                {{ call.speakers().length }} de {{ max }} lugares ocupados
              }
            </p>
            <div class="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                class="btn"
                [class.btn-line]="!call.isMuted()"
                [class.btn-action]="call.isMuted()"
                (click)="call.toggleMute()"
              >
                @if (call.isMuted()) {
                  <svg lucideMicOff aria-hidden="true"></svg> Ligar microfone
                } @else {
                  <svg lucideMic aria-hidden="true"></svg> Desligar microfone
                }
              </button>
              <button type="button" class="btn btn-danger" (click)="call.leave()">
                <svg lucideLogOut aria-hidden="true"></svg> Sair da sala
              </button>
            </div>
            @if (unreachable(); as names) {
              <p class="mx-auto max-w-prose text-sm text-soft">
                <strong>Você não conseguiu se ligar a {{ names }}.</strong> Acontece quando um dos
                dois está em internet de celular ou em rede de escola ou empresa. Trocar de rede e
                entrar de novo pode resolver.
              </p>
            }
          </section>
        } @else if (room.error()) {
          <app-notice
            heading="A sala não carregou"
            [text]="roomProblem()"
            [retryable]="true"
            (retry)="room.reload()"
          />
        } @else if (room.value(); as door) {
          <div class="door">
            <div class="who">
              @if (door.access !== 'outsider') {
                <app-voice-orbit [community]="data" [speakers]="waiting()" />
                <p class="text-center text-sm text-soft">{{ whoIsThere() }}</p>
              }
            </div>

            <div>
              @switch (door.access) {
                @case ('outsider') {
                  <h2 class="text-xl">A sala é de quem participa</h2>
                  <p class="mt-2 mb-5 max-w-prose text-soft">
                    Entre na comunidade e, depois de 3 dias, você já pode conversar por voz.
                  </p>
                  <app-join-button [community]="data" />
                }
                @case ('waiting') {
                  <h2 class="text-xl">Sua vez está chegando</h2>
                  <p class="mt-2 max-w-prose text-soft">
                    A sala abre depois de 3 dias participando, para ninguém criar uma conta só para
                    atrapalhar. Você pode entrar em {{ opensAt() }}.
                  </p>
                }
                @case ('removed') {
                  <h2 class="text-xl">A moderação tirou você da sala</h2>
                  <p class="mt-2 max-w-prose text-soft">Você pode voltar em {{ opensAt() }}.</p>
                }
                @case ('open') {
                  <h2 class="text-xl">Antes de entrar</h2>
                  <ul class="rules">
                    @for (rule of spokenRules; track rule.id) {
                      <li><app-rule-mark [mark]="rule.mark" /> {{ rule.title }}</li>
                    }
                  </ul>
                  <p class="mt-3 max-w-prose">
                    Não grave ninguém sem permissão. Valem também as outras
                    <a class="link" routerLink="/regras">regras da ORBIA</a>.
                  </p>
                  @if (data.rules) {
                    <h3 class="mt-7 text-lg">Regras desta comunidade</h3>
                    <app-markdown-text class="mt-2 block max-w-prose" [text]="data.rules" />
                  }

                  <h3 class="mt-7 text-lg">Quem está na sala pode descobrir o seu IP</h3>
                  <p class="mt-2 max-w-prose">
                    A voz vai direto do seu aparelho para o das outras pessoas, sem passar pela
                    ORBIA. O IP mostra a sua cidade aproximada e o seu provedor de internet. Se isso
                    for um problema para você, não entre.
                  </p>
                  <p class="mt-3 max-w-prose">
                    A ORBIA não grava nada. Se alguém passar do limite, chame a moderação na hora.
                  </p>

                  @if (door.people.length >= max) {
                    <p class="mt-8 font-semibold" role="status">
                      A sala está cheia: cabem {{ max }} pessoas. Espere alguém sair.
                    </p>
                  } @else {
                    <button
                      type="button"
                      class="btn btn-action mt-8"
                      [disabled]="call.isEntering()"
                      (click)="enter()"
                    >
                      <svg lucideMic aria-hidden="true"></svg>
                      {{ call.isEntering() ? 'Entrando…' : 'Entrar na sala' }}
                    </button>
                    <p class="mt-3 max-w-prose text-sm text-soft">
                      O navegador vai pedir para usar o seu microfone. Ao entrar, você concorda com
                      as regras acima.
                    </p>
                  }
                }
              }
            </div>
          </div>
        } @else {
          <app-loader label="Abrindo a sala" />
        }
      } @else {
        <app-loader label="Abrindo a sala" />
      }
      <p class="sr-only" role="status">{{ call.news() }}</p>
    </div>
  `,
  styles: `
    .page {
      max-width: 60rem;
      margin-inline: auto;
      padding: 1.5rem 1.25rem 6rem;
    }
    .room:focus,
    h1:focus {
      outline: none; /* recebem o foco só para o leitor de tela dizer onde a pessoa está */
    }
    .room {
      display: grid;
      gap: 1.25rem;
      margin-top: 0.5rem;
    }
    .room app-voice-orbit {
      width: min(100%, 30rem);
      margin-inline: auto;
    }
    .door {
      display: grid;
      gap: 1.5rem;
      margin-top: 1.5rem;
    }
    .who {
      width: min(100%, 20rem);
      margin-inline: auto;
    }
    .who:empty {
      display: none;
    }
    .rules {
      display: grid;
      gap: 0.75rem;
      margin-top: 1rem;
      font-weight: 600;
    }
    .rules li {
      display: flex;
      align-items: center;
      gap: 0.875rem;
    }
    @media (min-width: 52rem) {
      .door {
        grid-template-columns: 20rem minmax(0, 1fr);
        gap: 4rem;
        margin-top: 2.5rem;
      }
      .door:has(.who:empty) {
        grid-template-columns: 1fr;
      }
      .who {
        margin: -1.5rem 0 0;
      }
    }
  `,
})
export class VoicePage {
  private readonly voice = inject(Voice);
  private readonly communities = inject(Communities);
  private readonly confirm = inject(Confirm);
  private readonly toasts = inject(Toasts);
  private readonly title = inject(PageTitle);
  private readonly document = inject(DOCUMENT);
  protected readonly call = inject(VoiceCall);

  readonly slug = input.required<string>();

  protected readonly max = MAX_VOICES;
  protected readonly spokenRules = SPOKEN_RULES;

  protected readonly community = resource({
    params: () => this.slug(),
    loader: ({ params: slug }) => this.communities.bySlug(slug),
  });
  protected readonly problem = computed(() => toAppError(this.community.error()).message);

  private readonly communityId = computed(() =>
    this.community.hasValue() ? this.community.value().id : undefined,
  );
  protected readonly myRole = computed(() => this.communities.roleIn(this.communityId() ?? ''));
  protected readonly isInside = computed(() => this.call.place()?.slug === this.slug());

  // O papel entra nos parâmetros para a porta se atualizar quando a pessoa participa ou sai.
  protected readonly room = resource({
    params: () => {
      const id = this.communityId();
      return id && !this.isInside() ? { id, role: this.myRole() } : undefined;
    },
    loader: ({ params }) => this.voice.room(params.id),
  });
  protected readonly roomProblem = computed(() => toAppError(this.room.error()).message);
  protected readonly opensAt = computed(() => {
    const date = this.room.hasValue() ? this.room.value().opens_at : null;
    return date ? longDate(date) : '';
  });

  private readonly present = computed(() => (this.room.hasValue() ? this.room.value().people : []));
  protected readonly whoIsThere = computed(() =>
    whoIsIn(this.present().map((person) => person.display_name)),
  );
  /** De fora não dá para saber quem fala, só quem está. */
  protected readonly waiting = computed<Speaker[]>(() =>
    this.present().map((person) => ({
      person,
      isMe: false,
      state: 'connected',
      isMuted: false,
      isSpeaking: false,
    })),
  );

  protected readonly unreachable = computed(() =>
    nameList.format(
      this.call
        .speakers()
        .filter((speaker) => speaker.state === 'failed')
        .map((speaker) => speaker.person.display_name),
    ),
  );

  private readonly inside = viewChild<ElementRef<HTMLElement>>('inside');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  constructor() {
    // Entrar e sair trocam a tela, e o botão que tinha o foco some. Sem isto, quem usa teclado ou
    // leitor de tela voltaria para o começo do site.
    let wasInside: boolean | null = null;
    effect(() => {
      const isInside = this.isInside();
      const target = isInside ? this.inside() : this.heading();
      if (!target) {
        return; // ainda carregando
      }
      if (wasInside !== null && isInside !== wasInside) {
        target.nativeElement.focus();
      }
      wasInside = isInside;
    });
    effect(() => {
      if (this.community.hasValue()) {
        this.title.set(`Sala de voz de ${this.community.value().name}`);
      }
    });
    interval(10_000)
      .pipe(
        filter(() => !this.isInside() && !this.document.hidden),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.room.reload());
  }

  protected async enter(): Promise<void> {
    if (!this.community.hasValue()) {
      return;
    }
    const { id, slug, name } = this.community.value();
    try {
      await this.call.enter({ id, slug, name });
    } catch (error) {
      this.toasts.error(error);
      this.room.reload();
    }
  }

  protected async remove(person: VoicePerson): Promise<void> {
    const isSure = await this.confirm.ask({
      heading: `Tirar ${person.display_name} da sala?`,
      text: 'A pessoa só pode voltar daqui a 24 horas. Dá para desfazer antes disso na página de moderação.',
      action: 'Tirar da sala',
    });
    const communityId = this.communityId();
    if (!isSure || !communityId) {
      return;
    }
    try {
      await this.voice.moderate(communityId, person.person_id, false);
      this.toasts.ok(`${person.display_name} saiu da sala.`);
    } catch (error) {
      this.toasts.error(error);
    }
  }
}
