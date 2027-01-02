import { Component, DestroyRef, computed, inject, input, model, signal } from '@angular/core';
import { toAppError } from '../../core/errors';
import { ACCEPTED_IMAGES, type CommunityImage, Images } from '../../core/images';
import type { CommunityColor } from '../../core/models';
import { CommunityBanner } from '../../shared/community-banner';
import {
  COMMUNITY_COLORS,
  COMMUNITY_COLOR_KEYS,
  communityColor,
} from '../../shared/community-colors';
import { CommunityGlyph } from '../../shared/community-glyph';
import type { Look } from './communities';

const PICTURES: { kind: CommunityImage; name: string; hint: string }[] = [
  {
    kind: 'banner',
    name: 'banner',
    hint: 'Imagem larga fica melhor: aparece só a faixa do meio. JPEG, PNG ou WebP, até 15 MB.',
  },
  {
    kind: 'icon',
    name: 'ícone',
    hint: 'Aparece dentro de um círculo, no lugar do símbolo desenhado.',
  },
];

/** A cara da comunidade no formulário: cor, banner e ícone, com a prévia de como fica. */
@Component({
  selector: 'app-community-look',
  imports: [CommunityBanner, CommunityGlyph],
  template: `
    <h2 class="text-lg">Aparência</h2>
    <p class="mt-1 text-sm text-soft">
      A ORBIA desenha tudo a partir do endereço. Mude só o que quiser.
    </p>

    <div class="preview">
      <app-community-banner
        class="banner"
        [slug]="slug()"
        [color]="look().color"
        [image]="look().banner?.url ?? null"
        [members]="members()"
        [mine]="true"
      />
      <span class="bead">
        <app-community-glyph
          [slug]="slug()"
          [color]="look().color"
          [preview]="look().icon?.url ?? null"
          [weight]="2.6"
        />
      </span>
    </div>

    <fieldset class="field">
      <legend class="field-label">
        Cor: <span class="font-normal text-soft">{{ colors[current()].name }}</span>
      </legend>
      <div class="swatches">
        @for (key of keys; track key) {
          <label [style.--ring]="colors[key].mid" [style.--core]="colors[key].light">
            <input
              type="radio"
              name="community-color"
              class="sr-only"
              [checked]="key === current()"
              (change)="paint(key)"
            />
            <span class="sr-only">{{ colors[key].name }}</span>
          </label>
        }
      </div>
    </fieldset>

    @for (picture of pictures; track picture.kind) {
      <div>
        <div class="flex flex-wrap gap-1">
          <button type="button" class="btn btn-line" [disabled]="busy()" (click)="file.click()">
            {{ look()[picture.kind] ? 'Trocar' : 'Colocar' }} {{ picture.name }}
          </button>
          @if (look()[picture.kind]) {
            <button type="button" class="btn btn-bare" (click)="clear(picture.kind)">
              Tirar {{ picture.name }}
            </button>
          }
          <input
            #file
            type="file"
            class="hidden"
            [attr.data-kind]="picture.kind"
            [accept]="accept"
            (change)="choose(picture.kind, file)"
          />
        </div>
        @if (problem()?.kind === picture.kind) {
          <p class="field-error mt-2" role="alert">{{ problem()?.text }}</p>
        } @else {
          <p class="field-hint mt-2">{{ picture.hint }}</p>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1.25rem;
    }
    h2 + p {
      margin-top: -1rem;
    }
    .preview {
      position: relative;
      margin-bottom: 1.75rem;
    }
    .banner {
      aspect-ratio: 4 / 1;
      border-radius: 6px;
    }
    /* No celular o banner fica dentro do disco, que é menos largo. */
    @media (max-width: 39.99rem) {
      .banner {
        aspect-ratio: 5 / 2;
      }
    }
    /* Uma conta, como as do aro do disco. */
    .bead {
      position: absolute;
      left: 1rem;
      bottom: -1.75rem;
      display: grid;
      place-items: center;
      width: 4.5rem;
      height: 4.5rem;
      padding: 0.25rem;
      border-radius: 50%;
      background: var(--page);
    }
    .bead app-community-glyph {
      width: 100%;
    }
    .bead app-community-glyph:not(.picture) {
      width: 62%;
    }

    .swatches {
      display: flex;
      flex-wrap: wrap;
      margin-left: -0.375rem;
    }
    label {
      display: grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      border-radius: 50%;
      cursor: pointer;
    }
    label::before {
      content: '';
      width: 1.75rem;
      height: 1.75rem;
      border-radius: 50%;
      background: radial-gradient(circle, var(--core) 35%, var(--ring) 38%);
      transition: box-shadow 140ms;
    }
    label:hover::before {
      box-shadow:
        0 0 0 3px var(--page),
        0 0 0 5px var(--line);
    }
    label:has(:checked)::before {
      box-shadow:
        0 0 0 3px var(--page),
        0 0 0 5px var(--ink);
    }
    label:has(:focus-visible) {
      outline: 2px solid var(--focus);
      outline-offset: 1px;
    }
  `,
})
export class CommunityLook {
  private readonly images = inject(Images);

  readonly slug = input.required<string>();
  readonly look = model.required<Look>();
  readonly members = input(1);

  protected readonly pictures = PICTURES;
  protected readonly colors = COMMUNITY_COLORS;
  protected readonly keys = COMMUNITY_COLOR_KEYS;
  protected readonly accept = ACCEPTED_IMAGES.join(',');
  protected readonly current = computed(() => communityColor(this.slug(), this.look().color));
  protected readonly busy = signal(false);
  protected readonly problem = signal<{ kind: CommunityImage; text: string } | null>(null);

  // URL.createObjectURL segura a imagem na memória até alguém liberar.
  private readonly previews: string[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.previews.forEach((url) => URL.revokeObjectURL(url)));
  }

  protected paint(color: CommunityColor): void {
    this.look.update((look) => ({ ...look, color }));
  }

  protected clear(kind: CommunityImage): void {
    this.problem.set(null);
    this.look.update((look) => ({ ...look, [kind]: null }));
  }

  protected async choose(kind: CommunityImage, field: HTMLInputElement): Promise<void> {
    const file = field.files?.[0];
    field.value = '';
    if (!file) {
      return;
    }
    this.busy.set(true);
    this.problem.set(null);
    try {
      const blob = await this.images.prepareCommunityImage(file, kind);
      const url = URL.createObjectURL(blob);
      this.previews.push(url);
      this.look.update((look) => ({ ...look, [kind]: { url, blob } }));
    } catch (error) {
      this.problem.set({ kind, text: toAppError(error).message });
    } finally {
      this.busy.set(false);
    }
  }
}
