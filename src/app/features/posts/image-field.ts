import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { LucideImagePlus } from '@lucide/angular';
import { ACCEPTED_IMAGES, imageProblem } from '../../core/images';

/** Escolhe uma imagem: clicando, soltando o arquivo em cima ou colando. */
@Component({
  selector: 'app-image-field',
  imports: [LucideImagePlus],
  host: { '(document:paste)': 'pasted($event)' },
  template: `
    <label
      class="zone"
      [class.over]="isOver()"
      [class.filled]="preview()"
      (dragover)="$event.preventDefault(); isOver.set(true)"
      (dragleave)="isOver.set(false)"
      (drop)="dropped($event)"
    >
      @if (preview(); as url) {
        <img [src]="url" alt="Imagem escolhida" />
        <span class="change btn">Trocar imagem</span>
      } @else {
        <svg lucideImagePlus aria-hidden="true"></svg>
        <span class="font-semibold">Escolha uma imagem ou solte aqui</span>
        <span class="field-hint"
          >JPEG, PNG ou WebP, até 15 MB. Reduzimos o tamanho antes de enviar.</span
        >
      }
      <input
        #file
        type="file"
        class="sr-only"
        [accept]="accept"
        (change)="choose(file.files?.[0]); file.value = ''"
      />
    </label>
    @if (problem() || error(); as text) {
      <p class="field-error mt-2" role="alert">{{ text }}</p>
    }
  `,
  styles: `
    .zone {
      position: relative;
      display: grid;
      justify-items: center;
      align-content: center;
      gap: 0.375rem;
      min-height: 15rem;
      padding: 1.5rem;
      border-radius: 6px;
      background: var(--panel);
      text-align: center;
      cursor: pointer;
    }
    .zone svg {
      width: 2rem;
      height: 2rem;
      margin-bottom: 0.5rem;
      color: var(--link);
    }
    .zone:focus-within {
      outline: 2px solid var(--focus);
      outline-offset: 3px;
    }
    .over {
      box-shadow: inset 0 0 0 3px var(--violet);
    }
    .filled {
      padding: 0;
      overflow: hidden;
    }
    img {
      max-height: 32rem;
      max-width: 100%;
    }
    .change {
      position: absolute;
      right: 0.75rem;
      bottom: 0.75rem;
      background: var(--page);
      color: var(--ink);
    }
  `,
})
export class ImageField {
  /** Erro vindo do formulário, como "escolha uma imagem". */
  readonly error = input('');
  readonly chosen = output<File>();

  protected readonly accept = ACCEPTED_IMAGES.join(',');
  protected readonly isOver = signal(false);
  protected readonly preview = signal('');
  protected readonly problem = signal('');

  constructor() {
    // URL.createObjectURL segura o arquivo na memória até alguém liberar.
    inject(DestroyRef).onDestroy(() => URL.revokeObjectURL(this.preview()));
  }

  protected dropped(event: DragEvent): void {
    event.preventDefault();
    this.isOver.set(false);
    this.choose(event.dataTransfer?.files[0]);
  }

  protected pasted(event: ClipboardEvent): void {
    const file = [...(event.clipboardData?.files ?? [])].find((item) =>
      item.type.startsWith('image/'),
    );
    if (file) {
      event.preventDefault();
      this.choose(file);
    }
  }

  protected choose(file: File | undefined): void {
    if (!file) {
      return;
    }
    const problem = imageProblem(file);
    this.problem.set(problem ?? '');
    if (!problem) {
      URL.revokeObjectURL(this.preview());
      this.preview.set(URL.createObjectURL(file));
      this.chosen.emit(file);
    }
  }
}
