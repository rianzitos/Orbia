import { Component, computed, inject, input } from '@angular/core';
import { Images } from '../core/images';
import type { Person } from '../core/models';
import { hash } from './orbit-math';

// Pessoas são pontos, comunidades são órbitas: quem não tem foto vira um círculo cheio
// com a inicial, numa das cores da marca.
const FILLS = ['#5457e5', '#111827', '#3f4a63', '#7c7ff5'] as const;

@Component({
  selector: 'app-avatar',
  host: {
    'aria-hidden': 'true',
    '[class.nobody]': 'person() === null',
    '[style.background]': 'fill()',
  },
  template: `
    @if (photo(); as url) {
      <img [src]="url" alt="" loading="lazy" />
    } @else {
      <span>{{ initial() }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-grid;
      place-items: center;
      flex: none;
      width: 2rem;
      aspect-ratio: 1;
      border-radius: 50%;
      overflow: hidden;
      container-type: inline-size;
      box-shadow: 0 0 0 1px color-mix(in srgb, var(--cloud) 22%, transparent);
    }
    /* Um lugar vazio na órbita: a conta ou o comentário não existe mais. */
    :host(.nobody) {
      border: 2px dashed var(--line);
      box-shadow: none;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    span {
      font-family: var(--font-display);
      font-weight: 800;
      font-size: 46cqi;
      line-height: 1;
      color: #fff;
    }
  `,
})
export class Avatar {
  private readonly images = inject(Images);

  readonly person = input.required<Person | null>();

  protected readonly photo = computed(() => {
    const path = this.person()?.avatar_path;
    return path ? this.images.url('avatars', path) : null;
  });
  protected readonly fill = computed(() => {
    const person = this.person();
    return person ? FILLS[hash(person.username) % FILLS.length] : null;
  });
  protected readonly initial = computed(() =>
    this.person()?.display_name.trim().charAt(0).toUpperCase(),
  );
}
