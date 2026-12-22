import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Service, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface ConfirmData {
  heading: string;
  text: string;
  action: string;
}

/** Pergunta antes de algo que não tem volta. `if (await confirm.ask({...})) { ... }` */
@Service()
export class Confirm {
  private readonly dialog = inject(Dialog);

  async ask(data: ConfirmData): Promise<boolean> {
    const ref = this.dialog.open<boolean, ConfirmData>(ConfirmDialog, {
      data,
      role: 'alertdialog',
      backdropClass: 'dialog-backdrop',
      ariaLabelledBy: 'confirm-heading',
      ariaDescribedBy: 'confirm-text',
    });
    // Fechar com Esc ou clicando fora devolve undefined, que aqui significa "não".
    return (await firstValueFrom(ref.closed)) === true;
  }
}

@Component({
  selector: 'app-confirm-dialog',
  template: `
    <h2 id="confirm-heading" class="text-xl">{{ data.heading }}</h2>
    <p id="confirm-text" class="mt-2 text-soft">{{ data.text }}</p>
    <div class="mt-6 flex flex-wrap justify-end gap-2">
      <button type="button" class="btn btn-bare" (click)="ref.close(false)">Cancelar</button>
      <button type="button" class="btn btn-danger" (click)="ref.close(true)">
        {{ data.action }}
      </button>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: min(27rem, calc(100vw - 2.5rem));
      padding: 1.75rem;
      background: var(--page);
      border-radius: 20px;
    }
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
}
