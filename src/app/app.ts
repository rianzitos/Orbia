import { Component, DOCUMENT, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SiteHeader } from './layouts/site-header';
import { ToastOutlet } from './shared/toasts';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SiteHeader, ToastOutlet],
  template: `
    <button type="button" class="skip btn btn-action" (click)="skipToContent()">
      Pular para o conteúdo
    </button>
    <app-site-header />
    <router-outlet />
    <app-toast-outlet />
  `,
  styles: `
    .skip {
      position: fixed;
      z-index: 50;
      top: 0.75rem;
      left: 0.75rem;
      translate: 0 -200%;
    }
    .skip:focus-visible {
      translate: 0;
    }
  `,
})
export class App {
  private readonly document = inject(DOCUMENT);

  protected skipToContent(): void {
    this.document.getElementById('conteudo')?.focus();
  }
}
