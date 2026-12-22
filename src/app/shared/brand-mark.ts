import { Component } from '@angular/core';

/** Símbolo da ORBIA. Traçado idêntico ao do pacote de logos; a cor vem do texto em volta. */
@Component({
  selector: 'app-brand-mark',
  host: { 'aria-hidden': 'true' },
  template: `
    <svg viewBox="8 9 84 84" fill="none" stroke-width="7" stroke-linecap="round">
      <path
        stroke="currentColor"
        d="M74.7 25.3C63.8 14.4 46.5 11.8 32.8 18.8C17.7 26.5 10.6 44.6 15.3 61.2C20.4 79.1 38.3 90.2 56.4 86.9C69.6 84.5 80.8 75.1 85.4 62.7"
      />
      <path stroke="var(--signal)" d="M74.7 25.3C81.8 32.4 85.7 42.1 85.3 51.8" />
      <circle cx="74.7" cy="25.3" r="6.5" fill="var(--signal)" />
      <circle cx="15.5" cy="61.2" r="4.5" fill="currentColor" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      flex: none;
      width: 1.75rem;
      aspect-ratio: 1;
    }
    svg {
      display: block;
      width: 100%;
    }
  `,
})
export class BrandMark {}
