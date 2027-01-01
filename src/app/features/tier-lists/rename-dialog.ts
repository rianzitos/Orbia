import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Service, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ITEM_LENGTH } from './tier-draft';

export interface RenameData {
  label: string;
  /** Endereço da capa, se o item tiver uma. */
  image: string | null;
}

/** Pergunta o nome novo de um item. Devolve undefined se a pessoa desistir. */
@Service()
export class RenameItem {
  private readonly dialog = inject(Dialog);

  ask(data: RenameData): Promise<string | undefined> {
    const ref = this.dialog.open<string, RenameData>(RenameDialog, {
      data,
      autoFocus: '#item-name',
      backdropClass: 'dialog-backdrop',
      ariaLabelledBy: 'rename-heading',
      // O item que abriu o menu muda de lugar na tela: quem devolve o foco é o editor.
      restoreFocus: false,
    });
    return firstValueFrom(ref.closed);
  }
}

@Component({
  selector: 'app-rename-dialog',
  template: `
    <form (submit)="save($event, name.value)">
      <h2 id="rename-heading" class="text-xl">Nome do item</h2>
      <div class="mt-4 flex items-center gap-4">
        @if (data.image; as src) {
          <img [src]="src" alt="" />
        }
        <div class="field min-w-0 flex-1">
          <label for="item-name">Nome</label>
          <input
            #name
            id="item-name"
            class="input"
            [value]="data.label"
            [maxLength]="maxLength"
            autocomplete="off"
            required
            [attr.aria-describedby]="data.image ? 'item-name-hint' : null"
            (focus)="name.select()"
          />
        </div>
      </div>
      @if (data.image) {
        <p id="item-name-hint" class="field-hint mt-3">
          Aparece quando alguém passa o mouse ou toca na imagem, e é lido para quem não enxerga.
        </p>
      }
      <div class="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" class="btn btn-bare" (click)="ref.close()">Cancelar</button>
        <button type="submit" class="btn btn-action">Salvar nome</button>
      </div>
    </form>
  `,
  styles: `
    :host {
      display: block;
      width: min(27rem, calc(100vw - 2.5rem));
      padding: 1.75rem;
      background: var(--page);
      border-radius: 20px;
    }
    img {
      width: auto;
      max-width: 8rem;
      height: 6rem;
      object-fit: cover;
      border-radius: 6px;
    }
  `,
})
export class RenameDialog {
  protected readonly data = inject<RenameData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  protected readonly maxLength = ITEM_LENGTH;

  protected save(event: Event, name: string): void {
    event.preventDefault();
    this.ref.close(name);
  }
}
