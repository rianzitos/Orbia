import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import { Session } from '../../core/session';
import { fieldError } from '../../shared/validators';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'app-recover-page',
  imports: [ReactiveFormsModule, RouterLink, AuthFrame],
  template: `
    <app-auth-frame heading="Acontece" [progress]="sentTo() ? 1 : 0">
      @if (sentTo(); as email) {
        <!-- Não diz se a conta existe: senão, qualquer um descobre quem está cadastrado. -->
        <p>
          Se houver uma conta com <strong>{{ email }}</strong>, o link para criar uma senha nova já
          está a caminho.
        </p>
        <p class="mt-3 text-sm text-soft">Não chegou? Confira a caixa de spam.</p>
        <a class="btn btn-line mt-6" routerLink="/entrar">Voltar para entrar</a>
      } @else {
        <form (submit)="send($event)" class="grid gap-5">
          <p class="text-soft">Mandamos um link para você criar uma senha nova.</p>
          <div class="field">
            <label for="email">E-mail da conta</label>
            <input
              id="email"
              type="email"
              class="input"
              [formControl]="email"
              autocomplete="email"
              inputmode="email"
            />
            @if (problem() || error(email); as text) {
              <p class="field-error" role="alert">{{ text }}</p>
            }
          </div>
          <button type="submit" class="btn btn-action" [disabled]="busy()">Enviar link</button>
        </form>
        <p class="mt-6 text-sm"><a class="link" routerLink="/entrar">Lembrei, quero entrar</a></p>
      }
    </app-auth-frame>
  `,
})
export class RecoverPage {
  private readonly session = inject(Session);

  protected readonly email = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly sentTo = signal('');
  protected readonly error = fieldError;

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    if (this.email.invalid) {
      this.email.markAsTouched();
      return;
    }
    this.busy.set(true);
    this.problem.set('');
    try {
      await this.session.sendPasswordReset(this.email.value);
      this.sentTo.set(this.email.value);
    } catch (error) {
      this.problem.set(toAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
