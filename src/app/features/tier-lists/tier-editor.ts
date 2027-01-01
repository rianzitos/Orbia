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
  LucideImagePlus,
  LucidePlus,
  LucideTrash2,
} from '@lucide/angular';
import { AppError } from '../../core/errors';
import { ACCEPTED_IMAGES, Images, imageProblem } from '../../core/images';
import { plural } from '../../shared/format';
import { Toasts } from '../../shared/toasts';
import { nameFromFile, nextImageName } from './image-names';
import { RenameItem } from './rename-dialog';
import { TIER_COLORS, TIER_COLOR_KEYS } from './tier-colors';
import { ITEM_LENGTH, MAX_ITEMS, POOL, TIER_LENGTH, TierDraft } from './tier-draft';
import { type ItemMove, TierDropzone } from './tier-dropzone';

/** Quantas imagens são preparadas e enviadas ao mesmo tempo. Mais que isso pesa no celular. */
const UPLOADS_AT_ONCE = 3;

/** Monta uma tier list: arrastando, pelo menu de cada item ou só com o teclado. */
@Component({
  selector: 'app-tier-editor',
  host: {
    // No documento inteiro: um arquivo solto fora do alvo faria o navegador abrir a imagem
    // e a pessoa perderia o rascunho.
    '(document:dragover)': 'filesOver($event)',
    '(document:dragleave)': 'filesLeft($event)',
    '(document:drop)': 'filesDropped($event)',
    '(document:paste)': 'filesPasted($event)',
  },
  imports: [
    CdkDropListGroup,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    TierDropzone,
    LucideArrowDown,
    LucideArrowUp,
    LucideEllipsis,
    LucideImagePlus,
    LucidePlus,
    LucideTrash2,
  ],
  template: `
    <div cdkDropListGroup>
      <div class="field">
        <label for="new-items">Itens</label>
        <div class="entry">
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
          <button type="button" class="btn btn-line" (click)="files.click()">
            <svg lucideImagePlus aria-hidden="true"></svg> Escolher imagens
          </button>
        </div>
        <p id="new-items-hint" class="field-hint">
          Solte ou cole imagens em qualquer lugar da página. Para colocar vários nomes de uma vez,
          cole uma lista com um por linha. {{ draft().total() }} de {{ maxItems }}.
        </p>
      </div>

      <div class="pool" [class.waiting]="isOver()">
        <app-tier-dropzone
          [listId]="poolId"
          name="Itens para classificar"
          [items]="draft().pool()"
          [tiers]="draft().tiers()"
          [emptyText]="
            draft().total() === 0
              ? 'Os itens aparecem aqui. Depois é só arrastar para uma categoria.'
              : 'Tudo classificado.'
          "
          (moved)="move($event)"
          (nudged)="nudge($event)"
          (removed)="remove($event)"
          (renameWanted)="rename($event)"
          (imageWanted)="pickImage($event)"
          (imageRemoved)="draft().removeImage($event)"
        />
      </div>

      <ol class="mt-4 grid gap-1.5" aria-label="Categorias, da melhor para a pior">
        @for (tier of draft().tiers(); track tier.id; let first = $first; let last = $last) {
          <li class="tier" [attr.data-tier]="tier.id">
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
              (input)="renameTier(tier.id, $event)"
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
              (renameWanted)="rename($event)"
              (imageWanted)="pickImage($event)"
              (imageRemoved)="draft().removeImage($event)"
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

      <input
        #files
        type="file"
        class="hidden"
        multiple
        [accept]="accept"
        aria-label="Imagens para virar itens"
        (change)="chosen(files)"
      />
      <input
        #file
        type="file"
        class="hidden"
        [accept]="accept"
        aria-label="Imagem do item"
        (change)="replaced(file)"
      />
      <p class="field-hint mt-2" role="status">
        @if (draft().uploading(); as count) {
          {{ count === 1 ? 'Enviando 1 imagem…' : 'Enviando ' + count + ' imagens…' }}
        }
      </p>
    </div>
  `,
  styleUrl: './tier-editor.css',
})
export class TierEditor {
  private readonly images = inject(Images);
  private readonly renameItem = inject(RenameItem);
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
  protected readonly isOver = signal(false);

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

  protected async rename(itemId: string): Promise<void> {
    const item = this.draft().findItem(itemId);
    if (item) {
      const name = await this.renameItem.ask({
        label: item.label,
        image: this.images.itemUrl(item),
      });
      this.draft().renameItem(itemId, name ?? '');
      this.focusItem(itemId);
    }
  }

  protected renameTier(tierId: string, event: Event): void {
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

  protected chosen(field: HTMLInputElement): void {
    const files = [...(field.files ?? [])];
    field.value = ''; // permite escolher os mesmos arquivos de novo
    void this.addImages(files);
  }

  protected async replaced(field: HTMLInputElement): Promise<void> {
    const file = field.files?.[0];
    const target = this.imageTarget;
    field.value = '';
    if (file && target) {
      const reason = imageProblem(file);
      if (reason) {
        this.toasts.error(new AppError(reason, 'invalid'));
        return;
      }
      this.draft().startUpload(target);
      const problem = await this.upload(target, file);
      if (problem) {
        this.toasts.error(problem);
      }
    }
  }

  protected filesOver(event: DragEvent): void {
    if (hasFiles(event)) {
      event.preventDefault(); // sem isto, o navegador não deixa soltar
      this.isOver.set(true);
    }
  }

  protected filesLeft(event: DragEvent): void {
    // Trocar de elemento também conta como "sair". Sem relatedTarget, saiu da janela mesmo.
    if (!event.relatedTarget) {
      this.isOver.set(false);
    }
  }

  /** Solta em cima de uma categoria, a imagem já entra nela. */
  protected filesDropped(event: DragEvent): void {
    if (hasFiles(event)) {
      event.preventDefault();
      this.isOver.set(false);
      const tier = (event.target as Element).closest<HTMLElement>('[data-tier]');
      void this.addImages([...(event.dataTransfer?.files ?? [])], tier?.dataset['tier']);
    }
  }

  protected filesPasted(event: ClipboardEvent): void {
    const data = event.clipboardData;
    const files = [...(data?.files ?? [])];
    // Word e Excel copiam o texto junto com uma foto dele. Aí o que a pessoa quer é o texto.
    const isRichText = data?.types.includes('text/html') && data.types.includes('text/plain');
    if (files.length > 0 && !isRichText) {
      event.preventDefault();
      void this.addImages(files);
    }
  }

  private async addImages(files: File[], listId?: string): Promise<void> {
    const draft = this.draft();
    const usable = files.filter((file) => !imageProblem(file));
    const taken = new Set(draft.labels());
    const labels = usable.map((file) => {
      const label = nameFromFile(file.name) || nextImageName(taken);
      taken.add(label);
      return label;
    });
    const ids = draft.addImages(labels, listId);

    this.explainLeftOut(files.length - usable.length, usable.length - ids.length);
    if (ids.length > 0) {
      void this.announcer.announce(plural(ids.length, 'imagem adicionada', 'imagens adicionadas'));
    }

    // Uma fila só, atendida por três: a próxima começa quando qualquer uma termina.
    const queue = ids.map((id, index) => ({ id, file: usable[index] }));
    const problems: unknown[] = [];
    const attend = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const problem = await this.upload(next.id, next.file);
        if (problem) {
          problems.push(problem);
        }
      }
    };
    await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, attend));

    // Sem internet, todas falham juntas. Um aviso basta.
    if (problems.length === 1) {
      this.toasts.error(problems[0]);
    } else if (problems.length > 1) {
      this.toasts.error(
        new AppError(`${problems.length} imagens não subiram. Os itens ficaram só com o nome.`),
      );
    }
  }

  private explainLeftOut(unusable: number, overLimit: number): void {
    if (unusable > 0) {
      this.toasts.error(
        new AppError(
          `${plural(unusable, 'arquivo ficou', 'arquivos ficaram')} de fora. Use JPEG, PNG ou WebP de até 15 MB.`,
        ),
      );
    }
    if (overLimit > 0) {
      this.toasts.error(
        new AppError(`Cabem ${MAX_ITEMS} itens. ${plural(overLimit, 'ficou', 'ficaram')} de fora.`),
      );
    }
  }

  /** Devolve o erro em vez de lançar: uma imagem que falha não para as outras. */
  private async upload(itemId: string, file: File): Promise<unknown> {
    const draft = this.draft();
    if (draft.isClosed()) {
      return null;
    }
    try {
      const image = await this.images.prepareItemImage(file);
      draft.showPreview(itemId, URL.createObjectURL(image.small.blob));
      const { path } = await this.images.send(image);
      draft.finishUpload(itemId, path);
      if (draft.isClosed()) {
        void this.images.discard('post-images', [path]);
      }
      return null;
    } catch (error) {
      draft.finishUpload(itemId, null);
      return draft.isClosed() ? null : error;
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

function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false;
}
