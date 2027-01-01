import { Location } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../core/session';
import { RuleMark } from './rule-mark';
import { CONSEQUENCES, RULES, RULES_VERSION } from './rules';
import { RulesDial } from './rules-dial';

/** As regras que valem no site inteiro. O disco acompanha a leitura. */
@Component({
  selector: 'app-rules-page',
  imports: [RouterLink, RuleMark, RulesDial],
  template: `
    <app-rules-dial [stops]="stops" [activeId]="activeId()" (chosen)="goTo($event)" />

    <div class="text">
      <p class="lead">
        Valem em todas as comunidades. Cada uma pode ter as próprias regras, que se somam a estas.
      </p>

      @for (rule of rules; track rule.id) {
        <section #stop [id]="rule.id" [attr.aria-labelledby]="rule.id + '-title'">
          <app-rule-mark class="beside" [mark]="rule.mark" [weight]="2.6" />
          <h2 [id]="rule.id + '-title'" tabindex="-1">{{ rule.title }}</h2>
          <p class="body">{{ rule.text }}</p>
          <dl>
            <dt>Pode</dt>
            <dd>{{ rule.allowed }}</dd>
            <dt class="no">Não pode</dt>
            <dd>{{ rule.forbidden }}</dd>
          </dl>
        </section>
      }

      <section #stop class="last" [id]="after.id" [attr.aria-labelledby]="after.id + '-title'">
        <app-rule-mark class="beside" [mark]="after.mark" [weight]="2.6" />
        <h2 [id]="after.id + '-title'" tabindex="-1">{{ after.title }}</h2>
        <ol>
          <li>
            <strong>Você denuncia.</strong> A opção fica no menu de cada publicação e comentário.
            Quem publicou não é avisado, e a moderação não vê que foi você.
          </li>
          <li>
            <strong>A moderação da comunidade avalia.</strong> Ela pode tirar o conteúdo do ar. A
            decisão fica registrada e pode ser desfeita.
          </li>
          <li>
            <strong>Casos graves ou repetidos vão além.</strong> Quem mantém o site pode excluir a
            conta.
          </li>
        </ol>
        <p class="mt-8">
          Se alguém estiver em perigo, não espere por nós: ligue para a polícia, no 190.
        </p>

        @if (!session.isSignedIn()) {
          <a routerLink="/cadastro" class="btn btn-action mt-8">Criar conta</a>
        }
        <p class="mt-8 text-sm text-soft">
          Última mudança em {{ changedOn }}. Veja também
          <a class="link" routerLink="/privacidade">o que guardamos sobre você</a>.
        </p>
      </section>
    </div>
  `,
  styleUrl: './rules-page.css',
})
export class RulesPage {
  protected readonly session = inject(Session);
  private readonly location = inject(Location);

  protected readonly rules = RULES;
  protected readonly after = CONSEQUENCES;
  protected readonly stops = [...RULES, CONSEQUENCES];
  protected readonly changedOn = longDate(RULES_VERSION);

  protected readonly activeId = signal(RULES[0].id);
  private readonly sections = viewChildren<string, ElementRef<HTMLElement>>('stop', {
    read: ElementRef,
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') {
        return;
      }
      // A área observada é uma linha a 35% da altura da janela, mais ou menos onde o olho
      // está. A seção que cruza a linha é a que está sendo lida.
      const observer = new IntersectionObserver(
        (entries) => {
          const reading = entries.find((entry) => entry.isIntersecting);
          if (reading) {
            this.activeId.set(reading.target.id);
          }
        },
        { rootMargin: '-35% 0px -65% 0px' },
      );
      this.sections().forEach((section) => observer.observe(section.nativeElement));
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected goTo(id: string): void {
    const section = this.sections().find(({ nativeElement }) => nativeElement.id === id);
    const isCalm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    section?.nativeElement.scrollIntoView({ behavior: isCalm ? 'auto' : 'smooth' });
    // O foco vai junto: quem usa teclado ou leitor de tela continua dali.
    document.getElementById(`${id}-title`)?.focus({ preventScroll: true });
    this.location.replaceState(`/regras#${id}`);
  }
}

/** "2027-01-01" vira "1 de janeiro de 2027". */
function longDate(day: string): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(day),
  );
}
