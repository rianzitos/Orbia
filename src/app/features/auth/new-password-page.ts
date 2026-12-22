import { Component, inject, resource, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import { Session } from '../../core/session';
import { Toasts } from '../../shared/toasts';
import { fieldError, strongPassword } from '../../shared/validators';
import { AuthFrame } from './auth-frame';

/** Para onde leva o link do e-mail de recuperação. Também serve para trocar a senha. */
@Component({
  selector: 'app-new-password-page',
  imports: [ReactiveFormsModule, RouterLink, AuthFrame],
  template: `
    <app-auth-frame heading="Senha nova">
      @if (sessionReady.isLoading()) {
        <p class="text-soft" role="status">Conferindo o link…</p>
      } @else if (session.isSignedIn()) {
        <form (submit)="save($event)" class="grid gap-5">
          <div class="field">
            <label for="password">Senha nova</label>
            <input
              id="password"
              type="password"
              class="input"
              [formControl]="password"
              autocomplete="new-password"
              aria-describedby="password-hint"
            />
            @if (problem() || error(password); as text) {
              <p id="password-hint" class="field-error" role="alert">{{ text }}</p>
            } @else {
              <p id="password-hint" class="field-hint">
                8 caracteres ou mais, com letras e números.
              </p>
            }
          </div>
          <button type="submit" class="btn btn-action" [disabled]="busy()">Salvar senha</button>
        </form>
      } @else {
        <p>Este link venceu ou já foi usado. Peça outro para continuar.</p>
        <a class="btn btn-action mt-6" routerLink="/recuperar">Pedir outro link</a>
      }
    </app-auth-frame>
  `,
})
export class NewPasswordPage {
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  protected readonly sessionReady = resource({ loader: () => this.session.ready.then(() => true) });
  protected readonly password = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, strongPassword],
  });
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly error = fieldError;

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.password.invalid) {
      this.password.markAsTouched();
      return;
    }
    this.busy.set(true);
    this.problem.set('');
    try {
      await this.session.setPassword(this.password.value);
      this.toasts.ok('Senha alterada.');
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.problem.set(toAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
