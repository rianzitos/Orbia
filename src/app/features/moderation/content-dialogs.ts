import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Service, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toAppError } from '../../core/errors';
import type { ReportReason, ReportTarget } from '../../core/models';
import { Toasts } from '../../shared/toasts';
import { Moderation, REASONS } from './moderation';

interface Target {
  type: ReportTarget;
  id: string;
}

const WINDOW = `
  :host { display: block; width: min(29rem, calc(100vw - 2.5rem)); max-height: calc(100dvh - 2.5rem);
    overflow-y: auto; padding: 1.75rem; background: var(--page); border-radius: 20px; }
`;

/** Janelas de denunciar e de remover, usadas em publicações e comentários. */
@Service()
export class ContentDialogs {
  private readonly dialog = inject(Dialog);
  private readonly toasts = inject(Toasts);

  async report(target: Target): Promise<void> {
    if (await this.open(ReportDialog, target)) {
      this.toasts.ok('Denúncia enviada. A moderação vai avaliar.');
    }
  }

  async remove(target: Target): Promise<boolean> {
    const done = await this.open(RemoveDialog, target);
    if (done) {
      this.toasts.ok('Conteúdo removido.');
    }
    return done;
  }

  private async open(component: typeof ReportDialog | typeof RemoveDialog, data: Target) {
    const ref = this.dialog.open<boolean, Target, ReportDialog | RemoveDialog>(component, {
      data,
      backdropClass: 'dialog-backdrop',
      ariaLabelledBy: 'content-dialog-heading',
    });
    return (await firstValueFrom(ref.closed)) === true;
  }
}

@Component({
  selector: 'app-report-dialog',
  imports: [ReactiveFormsModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="send()">
      <h2 id="content-dialog-heading" class="text-xl">Denunciar conteúdo</h2>
      <p class="mt-1 text-sm text-soft">
        Só a moderação da comunidade vê a denúncia. Quem publicou não.
      </p>

      <fieldset class="mt-5 grid gap-1">
        <legend class="sr-only">Motivo</legend>
        @for (reason of reasons; track reason.value) {
          <label class="flex min-h-10 items-center gap-3">
            <input
              type="radio"
              class="size-5 accent-action"
              formControlName="reason"
              [value]="reason.value"
            />
            {{ reason.label }}
          </label>
        }
      </fieldset>
      <p class="mt-3 text-sm text-soft">
        Na dúvida, veja as
        <a class="link" href="/regras" target="_blank"
          >regras da ORBIA<span class="sr-only"> (abre em outra aba)</span></a
        >.
      </p>

      <div class="field mt-4">
        <label for="report-details">Quer explicar? (opcional)</label>
        <textarea
          id="report-details"
          class="input"
          rows="3"
          maxlength="500"
          formControlName="details"
        ></textarea>
      </div>

      @if (error()) {
        <p class="field-error mt-3" role="alert">{{ error() }}</p>
      }
      <div class="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" class="btn btn-bare" (click)="ref.close(false)">Cancelar</button>
        <button type="submit" class="btn btn-action" [disabled]="form.invalid || busy()">
          Enviar denúncia
        </button>
      </div>
    </form>
  `,
  styles: WINDOW,
})
export class ReportDialog {
  private readonly moderation = inject(Moderation);
  private readonly target = inject<Target>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);

  protected readonly reasons = REASONS;
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected readonly form = inject(FormBuilder).group({
    reason: inject(FormBuilder).control<ReportReason | null>(null, Validators.required),
    details: inject(FormBuilder).nonNullable.control(''),
  });

  protected async send(): Promise<void> {
    const { reason, details } = this.form.getRawValue();
    if (!reason) {
      return;
    }
    this.busy.set(true);
    try {
      await this.moderation.report(this.target, reason, details.trim());
      this.ref.close(true);
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.busy.set(false);
    }
  }
}

@Component({
  selector: 'app-remove-dialog',
  template: `
    <form (submit)="remove($event, reason.value)">
      <h2 id="content-dialog-heading" class="text-xl">Remover da comunidade</h2>
      <p class="mt-1 text-sm text-soft">
        O conteúdo sai do ar para todo mundo e a ação fica no registro. Dá para restaurar depois.
      </p>
      <div class="field mt-5">
        <label for="remove-reason">Motivo</label>
        <input
          #reason
          id="remove-reason"
          class="input"
          maxlength="500"
          placeholder="Ex.: propaganda repetida"
        />
      </div>
      @if (error()) {
        <p class="field-error mt-3" role="alert">{{ error() }}</p>
      }
      <div class="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" class="btn btn-bare" (click)="ref.close(false)">Cancelar</button>
        <button type="submit" class="btn btn-danger" [disabled]="busy()">Remover</button>
      </div>
    </form>
  `,
  styles: WINDOW,
})
export class RemoveDialog {
  private readonly moderation = inject(Moderation);
  private readonly target = inject<Target>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);

  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async remove(event: Event, reason: string): Promise<void> {
    event.preventDefault();
    this.busy.set(true);
    try {
      await this.moderation.act(this.target, 'remove', reason.trim());
      this.ref.close(true);
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.busy.set(false);
    }
  }
}
