import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import { safeReturnPath } from '../../core/guards';
import { Session } from '../../core/session';
import { formProgress } from '../../shared/form-progress';
import { fieldError } from '../../shared/validators';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'app-sign-in-page',
  imports: [ReactiveFormsModule, RouterLink, AuthFrame],
  template: `
    <app-auth-frame heading="Que bom ver você" [progress]="progress()">
      <form [formGroup]="form" (ngSubmit)="enter()" class="grid gap-5">
        <div class="field">
          <label for="email">E-mail</label>
          <input
            id="email"
            type="email"
            class="input"
            formControlName="email"
            autocomplete="email"
            inputmode="email"
          />
          @if (error(form.controls.email); as text) {
            <p class="field-error">{{ text }}</p>
          }
        </div>
        <div class="field">
          <label for="password">Senha</label>
          <input
            id="password"
            type="password"
            class="input"
            formControlName="password"
            autocomplete="current-password"
          />
          @if (error(form.controls.password); as text) {
            <p class="field-error">{{ text }}</p>
          }
        </div>
        @if (problem()) {
          <p class="field-error" role="alert">{{ problem() }}</p>
        }
        <button type="submit" class="btn btn-action" [disabled]="busy()">Entrar</button>
      </form>
      <p class="mt-6 text-sm text-soft">
        <a class="link" routerLink="/recuperar">Esqueci minha senha</a>
      </p>
      <p class="mt-2 text-sm text-soft">
        Ainda não tem conta?
        <a class="link" routerLink="/cadastro" queryParamsHandling="preserve">Criar conta</a>
      </p>
    </app-auth-frame>
  `,
})
export class SignInPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  readonly voltar = input<string>();

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly progress = formProgress(this.form);
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly error = fieldError;

  protected async enter(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.busy.set(true);
    this.problem.set('');
    try {
      await this.session.signIn(email, password);
      await this.router.navigateByUrl(safeReturnPath(this.voltar()));
    } catch (error) {
      this.problem.set(toAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
