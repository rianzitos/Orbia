import { Component, computed, input, output } from '@angular/core';
import { RuleMark } from './rule-mark';
import type { Rule } from './rules';

export type Stop = Pick<Rule, 'id' | 'label' | 'mark'>;

/**
 * O disco do site, com as regras no lugar das comunidades. Ele gira para acompanhar a
 * leitura, em vez de ser girado com a mão.
 *
 * Usa a mesma folha de estilo do disco de navegação: a geometria é uma só. Aqui o aro não
 * dá a volta: o que já foi lido fica para cima e o que falta, para baixo.
 */
@Component({
  selector: 'app-rules-dial',
  imports: [RuleMark],
  template: `
    <div class="disc"></div>
    <div class="core">
      <div class="title">
        @for (stop of [active()]; track stop.id) {
          <app-rule-mark class="big" [mark]="stop.mark" [weight]="2.2" [drawn]="true" />
        }
        <h1>Regras da ORBIA</h1>
      </div>
    </div>

    <nav aria-label="Regras">
      <ul>
        @for (stop of stops(); track stop.id; let index = $index) {
          <li [style.--offset]="index - activeIndex()" [class.active]="stop.id === activeId()">
            <a
              [href]="'/regras#' + stop.id"
              [attr.aria-current]="stop.id === activeId() ? 'location' : null"
              (click)="choose($event, stop.id)"
            >
              <span class="bead"><app-rule-mark [mark]="stop.mark" /></span>
              <span class="label">{{ stop.label }}</span>
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
  styleUrl: '../../layouts/dial.css',
  styles: `
    .title {
      display: grid;
      gap: 1.25rem;
    }
    h1 {
      font-size: 2rem;
      line-height: 1.04;
    }
    .big {
      display: none;
    }
    @media (min-width: 68rem) {
      h1 {
        font-size: 2.25rem;
        max-width: 7ch;
      }
      .big {
        display: block;
        width: 7.5rem;
      }
    }
    /* Janela baixa: o disco encolhe e o título precisa caber nele em duas linhas. Os nomes das
       regras são curtos, então dá para juntar mais os símbolos, e o último não sai da tela. */
    @media (min-width: 68rem) and (max-height: 50rem) {
      :host {
        --turn: 9deg;
      }
      h1 {
        font-size: 1.75rem;
      }
      .big {
        width: 6rem;
      }
    }
  `,
})
export class RulesDial {
  readonly stops = input.required<readonly Stop[]>();
  readonly activeId = input.required<string>();
  readonly chosen = output<string>();

  protected readonly activeIndex = computed(() =>
    Math.max(
      0,
      this.stops().findIndex((stop) => stop.id === this.activeId()),
    ),
  );
  protected readonly active = computed(() => this.stops()[this.activeIndex()]);

  protected choose(event: MouseEvent, id: string): void {
    // Ctrl+clique e afins continuam abrindo o link em outra aba.
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    event.preventDefault();
    this.chosen.emit(id);
  }
}
