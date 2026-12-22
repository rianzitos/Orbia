import { Component, input } from '@angular/core';

/**
 * Moldura das páginas de conta: o mesmo disco do feed, maior, com o título dentro.
 * O ponto ciano anda pelo aro conforme o formulário é preenchido e termina na altura
 * do botão.
 */
@Component({
  selector: 'app-auth-frame',
  template: `
    <div class="disc" aria-hidden="true"></div>
    <span class="dot" aria-hidden="true" [style.--progress]="progress()"></span>
    <h1>{{ heading() }}</h1>
    <div class="form"><ng-content /></div>
  `,
  styleUrl: './auth-frame.css',
})
export class AuthFrame {
  readonly heading = input.required<string>();
  /** De 0 a 1: quanto do formulário já está certo. */
  readonly progress = input(0);
}
