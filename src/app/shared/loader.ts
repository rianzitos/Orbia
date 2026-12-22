import { Component, input } from '@angular/core';

/** Carregando: o próprio anel da marca, girando. */
@Component({
  selector: 'app-loader',
  host: { role: 'status' },
  template: `
    <svg
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      stroke-width="3.5"
      aria-hidden="true"
    >
      <path d="M35.5 23.5A16 16 0 1 1 31.3 8.7" stroke-linecap="round" />
      <circle cx="31.3" cy="8.7" r="3.6" fill="var(--violet)" stroke="none" />
    </svg>
    <span class="sr-only">{{ label() }}</span>
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      padding: 4rem 0;
      color: var(--line);
    }
    svg {
      width: 2.75rem;
      animation: turn 1.1s linear infinite;
    }
    @keyframes turn {
      to {
        rotate: 360deg;
      }
    }
  `,
})
export class Loader {
  readonly label = input('Carregando');
}
