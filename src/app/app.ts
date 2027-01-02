import { Component, DOCUMENT, computed, inject } from '@angular/core';
import { Router, RouterOutlet, isActive } from '@angular/router';
import { VoiceBar } from './features/voice/voice-bar';
import { VoiceStatus } from './features/voice/voice-status';
import { SiteHeader } from './layouts/site-header';
import { ToastOutlet } from './shared/toasts';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SiteHeader, ToastOutlet, VoiceBar],
  host: { '[class.in-call]': 'showsCall()' },
  template: `
    <button type="button" class="skip btn btn-action" (click)="skipToContent()">
      Pular para o conteúdo
    </button>
    <app-site-header />
    <router-outlet />
    <!-- Baixado só quando alguém entra numa sala. -->
    @defer (when showsCall()) {
      @if (showsCall()) {
        <app-voice-bar />
      }
    }
    <app-toast-outlet />
  `,
  styles: `
    /* Os avisos sobem para não cobrir a barra da sala. */
    :host(.in-call) {
      --toast-lift: 4.25rem;
    }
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
  private readonly router = inject(Router);
  private readonly voice = inject(VoiceStatus);

  /** A página da sala já tem os próprios botões. */
  protected readonly showsCall = computed(() => {
    const place = this.voice.place();
    return place !== null && !isActive(`/c/${place.slug}/voz`, this.router)();
  });

  protected skipToContent(): void {
    this.document.getElementById('conteudo')?.focus();
  }
}
