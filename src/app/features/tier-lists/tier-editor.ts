import { LiveAnnouncer } from '@angular/cdk/a11y';
import { CdkDropListGroup } from '@angular/cdk/drag-drop';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideArrowDown,
  LucideArrowUp,
  LucideEllipsis,
  LucidePlus,
  LucideTrash2,
} from '@lucide/angular';
import { AppError } from '../../core/errors';
import { ACCEPTED_IMAGES, Images } from '../../core/images';
import { plural } from '../../shared/format';
import { Toasts } from '../../shared/toasts';
import { TIER_COLORS, TIER_COLOR_KEYS } from './tier-colors';
import { ITEM_LENGTH, MAX_ITEMS, POOL, TIER_LENGTH, TierDraft } from './tier-draft';
import { type ItemMove, TierDropzone } from './tier-dropzone';

/** Monta uma tier list: arrastando, pelo menu de cada item ou só com o teclado. */
@Component({
  selector: 'app-tier-editor',
  imports: [
    CdkDropListGroup,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    TierDropzone,
    LucideArrowDown,
    LucideArrowUp,
    LucideEllipsis,
    LucidePlus,
    LucideTrash2,
  ],
  template: `
    <div cdkDropListGroup>
      <div class="field">
        <label for="new-items">Itens</label>
        <div class="flex gap-2">
          <textarea
            #box
            id="new-items"
            class="input"
            rows="1"
            placeholder="Nome do item"
            aria-describedby="new-items-hint"
            (keydown.enter)="add($event)"
            (paste)="onPaste()"
          ></textarea>
          <button type="button" class="btn btn-line" (click)="add($event)">Adicionar</button>
        </div>
        <p id="new-items-hint" class="field-hint">
          Enter adiciona. Para colocar vários de uma vez, cole uma lista com um item por linha.
          {{ draft().total() }} de {{ maxItems }}.
        </p>
      </div>

      <div class="pool">
        <app-tier-dropzone
          [listId]="poolId"
          name="Itens para classificar"
          [items]="draft().pool()"
          [tiers]="draft().tiers()"
          [emptyText]="
            draft().total() === 0
              ? 'Os itens aparecem aqui. Depois é só arrastar.'
              : 'Tudo classificado.'
          "
          (moved)="move($event)"
          (nudged)="nudge($event)"
          (removed)="remove($event)"
          (imageWanted)="pickImage($event)"
          (imageRemoved)="draft().setImage($event, null)"
        />
      </div>

      <ol class="mt-4 grid gap-1.5" aria-label="Categorias, da melhor para a pior">
        @for (tier of draft().tiers(); track tier.id; let first = $first; let last = $last) {
          <li class="tier">
            <input
              class="name"
              [id]="'tier-' + tier.id"
              [style.background]="colors[tier.color_key].fill"
              [style.color]="colors[tier.color_key].ink"
              [value]="tier.label"
              [attr.aria-label]="'Nome da categoria ' + ($index + 1)"
              [attr.aria-invalid]="tier.label.trim() === ''"
              placeholder="Nome"
              [maxLength]="tierLength"
              autocomplete="off"
              (input)="rename(tier.id, $event)"
            />
            <app-tier-dropzone
              class="min-w-0"
              [listId]="tier.id"
              [name]="'Categoria ' + tier.label"
              [items]="tier.items"
              [tiers]="draft().tiers()"
              (moved)="move($event)"
              (nudged)="nudge($event)"
              (removed)="remove($event)"
              (imageWanted)="pickImage($event)"
              (imageRemoved)="draft().setImage($event, null)"
            />
            <button
              type="button"
              class="btn btn-bare btn-round self-center"
              [cdkMenuTriggerFor]="options"
              [attr.aria-label]="'Opções da categoria ' + tier.label"
            >
              <svg lucideEllipsis aria-hidden="true"></svg>
            </button>

            <ng-template #options>
              <div class="menu" cdkMenu>
                <div class="flex gap-1 p-2" role="group" aria-label="Cor">
                  @for (key of colorKeys; track key) {
                    <button
                      type="button"
                      cdkMenuItem
                      class="swatch"
                      role="menuitemradio"
                      [attr.aria-checked]="tier.color_key === key"
                      [attr.aria-label]="colors[key].name"
                      [style.background]="colors[key].fill"
                      (cdkMenuItemTriggered)="draft().editTier(tier.id, { color_key: key })"
                    ></button>
                  }
                </div>
                @if (!first) {
                  <button
                    type="button"
                    cdkMenuItem
                    class="menu-item"
                    (cdkMenuItemTriggered)="draft().moveTier(tier.id, -1)"
                  >
                    <svg lucideArrowUp aria-hidden="true"></svg> Subir
                  </button>
                }
                @if (!last) {
                  <button
                    type="button"
                    cdkMenuItem
                    class="menu-item"
                    (cdkMenuItemTriggered)="draft().moveTier(tier.id, 1)"
                  >
                    <svg lucideArrowDown aria-hidden="true"></svg> Descer
                  </button>
                }
                @if (draft().canRemoveTier()) {
                  <button
                    type="button"
                    cdkMenuItem
                    class="menu-item"
                    (cdkMenuItemTriggered)="draft().removeTier(tier.id)"
                  >
                    <svg lucideTrash2 aria-hidden="true"></svg> Excluir categoria
                  </button>
                }
              </div>
            </ng-template>
          </li>
        }
      </ol>

      @if (draft().canAddTier()) {
        <button type="button" class="btn btn-bare mt-2" (click)="addTier()">
          <svg lucidePlus aria-hidden="true"></svg> Adicionar categoria
        </button>
      }

      <input #file type="file" class="hidden" [accept]="accept" (change)="upload(file)" />
      @if (isUploading()) {
        <p class="field-hint mt-2" role="status">Enviando imagem…</p>
      }
    </div>
  `,
  styleUrl: './tier-editor.css',
})
export class TierEditor {
  private readonly images = inject(Images);
  private readonly toasts = inject(Toasts);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly injector = inject(Injector);
  private readonly box = viewChild.required<ElementRef<HTMLTextAreaElement>>('box');
  private readonly file = viewChild.required<ElementRef<HTMLInputElement>>('file');

  readonly draft = input.required<TierDraft>();

  protected readonly poolId = POOL;
  protected readonly maxItems = MAX_ITEMS;
  protected readonly tierLength = TIER_LENGTH;
  protected readonly colors = TIER_COLORS;
  protected readonly colorKeys = TIER_COLOR_KEYS;
  protected readonly accept = ACCEPTED_IMAGES.join(',');
  protected readonly isUploading = signal(false);

  private imageTarget: string | null = null;

  protected add(event: Event): void {
    event.preventDefault();
    this.addFromBox();
  }

  // O texto colado só está no campo depois que o evento termina.
  protected onPaste(): void {
    setTimeout(() => {
      if (this.box().nativeElement.value.includes('\n')) {
        this.addFromBox();
      }
    });
  }

  private addFromBox(): void {
    const box = this.box().nativeElement;
    if (box.value.split('\n').some((line) => line.trim().length > ITEM_LENGTH)) {
      this.toasts.ok(`Nomes com mais de ${ITEM_LENGTH} letras foram encurtados.`);
    }
    const left = this.draft().addItems(box.value);
    box.value = '';
    box.focus();
    if (left > 0) {
      this.toasts.error(
        new AppError(`Cabem ${MAX_ITEMS} itens. ${plural(left, 'ficou', 'ficaram')} de fora.`),
      );
    }
  }

  protected move({ itemId, listId, index }: ItemMove): void {
    this.draft().moveItem(itemId, listId, index);
    // Quem usa leitor de tela não vê o item mudar de lugar, então a gente conta.
    const item = this.draft().findItem(itemId);
    const tier = this.draft()
      .tiers()
      .find((candidate) => candidate.id === listId);
    void this.announcer.announce(
      tier ? `${item?.label} em ${tier.label}` : `${item?.label} fora das categorias`,
    );
    this.focusItem(itemId);
  }

  protected nudge({ itemId, step }: { itemId: string; step: -1 | 1 }): void {
    this.draft().nudgeItem(itemId, step);
    this.focusItem(itemId);
  }

  protected remove(itemId: string): void {
    this.draft().removeItem(itemId);
    this.box().nativeElement.focus();
  }

  protected rename(tierId: string, event: Event): void {
    this.draft().editTier(tierId, { label: (event.target as HTMLInputElement).value });
  }

  protected addTier(): void {
    this.draft().addTier();
    const id = this.draft().tiers().at(-1)?.id;
    this.afterRender(() => document.getElementById(`tier-${id}`)?.focus());
  }

  protected pickImage(itemId: string): void {
    this.imageTarget = itemId;
    this.file().nativeElement.click();
  }

  protected async upload(field: HTMLInputElement): Promise<void> {
    const file = field.files?.[0];
    const target = this.imageTarget;
    field.value = ''; // permite escolher o mesmo arquivo de novo
    if (!file || !target) {
      return;
    }
    this.isUploading.set(true);
    try {
      const { path } = await this.images.uploadPostImage(file);
      this.draft().setImage(target, path);
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.isUploading.set(false);
    }
  }

  private focusItem(itemId: string): void {
    this.afterRender(() =>
      document.getElementById(`item-${itemId}`)?.focus({ preventScroll: true }),
    );
  }

  // O elemento só existe no lugar novo depois que o Angular redesenha a tela.
  private afterRender(action: () => void): void {
    afterNextRender(action, { injector: this.injector });
  }
}
