import { type CdkDragDrop, CdkDrag, CdkDragPlaceholder, CdkDropList } from '@angular/cdk/drag-drop';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, input, output } from '@angular/core';
import { LucideImage, LucideImageOff, LucidePencil, LucideTrash2 } from '@lucide/angular';
import { type DraftItem, type DraftTier, POOL } from './tier-draft';
import { TierItemTile } from './tier-item-tile';

export interface ItemMove {
  itemId: string;
  listId: string;
  index?: number;
}

/**
 * Um lugar onde os itens podem ser soltos: uma categoria ou a lista dos que faltam.
 * Clicar num item (ou Enter nele) abre um menu que faz o mesmo que arrastar.
 */
@Component({
  selector: 'app-tier-dropzone',
  imports: [
    CdkDropList,
    CdkDrag,
    CdkDragPlaceholder,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    LucideImage,
    LucideImageOff,
    LucidePencil,
    LucideTrash2,
    TierItemTile,
  ],
  template: `
    <ul
      cdkDropList
      cdkDropListOrientation="mixed"
      [cdkDropListData]="listId()"
      [attr.aria-label]="name()"
      (cdkDropListDropped)="dropped($event)"
    >
      @for (item of items(); track item.id) {
        <li cdkDrag [cdkDragData]="item.id" [cdkDragStartDelay]="{ touch: 180, mouse: 0 }">
          <button
            type="button"
            class="grip"
            [class.pictured]="item.image_path || item.isUploading"
            [id]="'item-' + item.id"
            [cdkMenuTriggerFor]="menu"
            [cdkMenuTriggerData]="{ item }"
          >
            <app-tier-item [item]="item" [isUploading]="item.isUploading === true" />
          </button>
          <span
            class="slot"
            [class.pictured]="item.image_path || item.isUploading"
            *cdkDragPlaceholder
          >
            <app-tier-item [item]="item" [isUploading]="item.isUploading === true" />
          </span>
        </li>
      } @empty {
        <li class="empty">{{ emptyText() }}</li>
      }
    </ul>

    <ng-template #menu let-item="item">
      <div class="menu" cdkMenu [attr.aria-label]="'Ações de ' + item.label">
        @for (tier of tiers(); track tier.id) {
          @if (tier.id !== listId()) {
            <button
              type="button"
              cdkMenuItem
              class="menu-item"
              (cdkMenuItemTriggered)="moved.emit({ itemId: item.id, listId: tier.id })"
            >
              Mover para {{ tier.label || 'categoria sem nome' }}
            </button>
          }
        }
        @if (listId() !== pool) {
          <button
            type="button"
            cdkMenuItem
            class="menu-item"
            (cdkMenuItemTriggered)="moved.emit({ itemId: item.id, listId: pool })"
          >
            Tirar da categoria
          </button>
          <button
            type="button"
            cdkMenuItem
            class="menu-item"
            (cdkMenuItemTriggered)="nudged.emit({ itemId: item.id, step: -1 })"
          >
            Mover para antes
          </button>
          <button
            type="button"
            cdkMenuItem
            class="menu-item"
            (cdkMenuItemTriggered)="nudged.emit({ itemId: item.id, step: 1 })"
          >
            Mover para depois
          </button>
        }
        <div class="my-1.5 h-px bg-line" role="separator"></div>
        <button
          type="button"
          cdkMenuItem
          class="menu-item"
          (cdkMenuItemTriggered)="renameWanted.emit(item.id)"
        >
          <svg lucidePencil aria-hidden="true"></svg> Mudar o nome
        </button>
        @if (!item.isUploading) {
          <button
            type="button"
            cdkMenuItem
            class="menu-item"
            (cdkMenuItemTriggered)="imageWanted.emit(item.id)"
          >
            <svg lucideImage aria-hidden="true"></svg>
            {{ item.image_path ? 'Trocar imagem' : 'Colocar imagem' }}
          </button>
        }
        @if (item.image_path && !item.isUploading) {
          <button
            type="button"
            cdkMenuItem
            class="menu-item"
            (cdkMenuItemTriggered)="imageRemoved.emit(item.id)"
          >
            <svg lucideImageOff aria-hidden="true"></svg> Tirar imagem
          </button>
        }
        <button
          type="button"
          cdkMenuItem
          class="menu-item"
          (cdkMenuItemTriggered)="removed.emit(item.id)"
        >
          <svg lucideTrash2 aria-hidden="true"></svg> Excluir item
        </button>
      </div>
    </ng-template>
  `,
  styleUrl: './tier-dropzone.css',
})
export class TierDropzone {
  protected readonly pool = POOL;

  readonly listId = input.required<string>();
  readonly name = input.required<string>();
  readonly items = input.required<DraftItem[]>();
  readonly tiers = input.required<DraftTier[]>();
  readonly emptyText = input('');

  readonly moved = output<ItemMove>();
  readonly nudged = output<{ itemId: string; step: -1 | 1 }>();
  readonly removed = output<string>();
  readonly renameWanted = output<string>();
  readonly imageWanted = output<string>();
  readonly imageRemoved = output<string>();

  protected dropped(event: CdkDragDrop<string, string, string>): void {
    this.moved.emit({
      itemId: event.item.data,
      listId: event.container.data,
      index: event.currentIndex,
    });
  }
}
