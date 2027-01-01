import { Component, computed, inject, input, signal } from '@angular/core';
import { Images } from '../../core/images';
import type { TierItem } from '../../core/models';

/**
 * Um item da tier list, igual na leitura e no editor.
 *
 * Com imagem, ela fala sozinha: o nome vira a descrição para quem não enxerga e aparece
 * por cima ao passar o mouse, tocar ou chegar com o teclado. Sem imagem, é só o nome.
 */
@Component({
  selector: 'app-tier-item',
  host: { '[class.cover]': 'url() || isUploading()', '[class.sending]': 'isUploading()' },
  template: `
    @if (url(); as src) {
      <img
        [src]="src"
        [alt]="item().label"
        draggable="false"
        decoding="async"
        (error)="broken.set(src)"
      />
      <span class="name" [class.long]="item().label.length > 18" aria-hidden="true">
        <span>{{ item().label }}</span>
      </span>
    } @else if (isUploading()) {
      <span class="waiting">{{ item().label }}</span>
    } @else {
      {{ item().label }}
    }
  `,
  styleUrl: './tier-item-tile.css',
})
export class TierItemTile {
  private readonly images = inject(Images);

  readonly item = input.required<TierItem>();
  readonly isUploading = input(false);

  // Imagem que não abre não pode levar o item junto: ele volta a ser só o nome.
  protected readonly broken = signal<string | null>(null);
  protected readonly url = computed(() => {
    const url = this.images.itemUrl(this.item());
    return url === this.broken() ? null : url;
  });
}
