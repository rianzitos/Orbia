import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import { safeReturnPath } from '../../core/guards';
import { Session } from '../../core/session';
import { formProgress } from '../../shared/form-progress';
import {
  canSubmit,
  fieldError,
  mustAccept,
  strongPassword,
  trimmedMin,
  usernamePattern,
} from '../../shared/validators';
import { Profiles } from '../profile/profiles';
import { usernameFree } from '../profile/username-free';
import { RULES_VERSION } from '../rules/rules';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'app-sign-up-page',
  imports: [ReactiveFormsModule, RouterLink, AuthFrame],
  template: `
    @if (sentTo(); as email) {
      <app-auth-frame heading="Falta um passo" [progress]="1">
        <p>
          Mandamos um link para <strong>{{ email }}</strong>. Abra o e-mail e clique nele para
          ativar a conta.
        </p>
        <p class="mt-3 text-sm text-soft">Não chegou? Confira a caixa de spam.</p>
        <a class="btn btn-line mt-6" routerLink="/entrar" queryParamsHandling="preserve"
          >Já confirmei, entrar</a
        >
      </app-auth-frame>
    } @else {
      <app-auth-frame heading="Entre em órbita" [progress]="progress()">
        <form [formGroup]="form" (ngSubmit)="create()" class="grid gap-5">
          <div class="field">
            <label for="display-name">Seu nome</label>
            <input
              id="display-name"
              class="input"
              formControlName="displayName"
              autocomplete="name"
              maxlength="50"
            />
            @if (error(form.controls.displayName); as text) {
              <p class="field-error">{{ text }}</p>
            }
          </div>
          <div class="field">
            <label for="username">Nome de usuário</label>
            <input
              id="username"
              class="input"
              formControlName="username"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              maxlength="24"
              aria-describedby="username-hint"
            />
            @if (error(form.controls.username); as text) {
              <p id="username-hint" class="field-error">{{ text }}</p>
            } @else {
              <p id="username-hint" class="field-hint">
                Aparece no endereço do seu perfil. Letras minúsculas, números e _.
              </p>
            }
          </div>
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
              autocomplete="new-password"
              aria-describedby="password-hint"
            />
            @if (error(form.controls.password); as text) {
              <p id="password-hint" class="field-error">{{ text }}</p>
            } @else {
              <p id="password-hint" class="field-hint">
                8 caracteres ou mais, com letras e números.
              </p>
            }
          </div>
          <div class="field">
            <div class="flex items-start gap-3">
              <input
                id="rules"
                type="checkbox"
                class="mt-0.5 size-5 flex-none accent-action"
                formControlName="rules"
                [attr.aria-describedby]="error(form.controls.rules) ? 'rules-error' : null"
              />
              <!-- O link abre em outra aba para não apagar o que já foi preenchido. -->
              <label for="rules" class="text-sm">
                Li e vou seguir as
                <a class="link" href="/regras" target="_blank"
                  >regras da ORBIA<span class="sr-only"> (abre em outra aba)</span></a
                >
              </label>
            </div>
            @if (error(form.controls.rules); as text) {
              <p id="rules-error" class="field-error">{{ text }}</p>
            }
          </div>
          @if (problem()) {
            <p class="field-error" role="alert">{{ problem() }}</p>
          }
          <button type="submit" class="btn btn-action" [disabled]="busy()">Criar conta</button>
        </form>
        <p class="mt-6 text-sm text-soft">
          Já tem conta?
          <a class="link" routerLink="/entrar" queryParamsHandling="preserve">Entrar</a>
        </p>
        <p class="mt-2 text-sm text-soft">
          Veja <a class="link" routerLink="/privacidade">o que guardamos sobre você</a>.
        </p>
      </app-auth-frame>
    }
  `,
})
export class SignUpPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  readonly voltar = input<string>();

  protected readonly form = inject(FormBuilder).nonNullable.group({
    displayName: ['', [Validators.required, trimmedMin(1), Validators.maxLength(50)]],
    username: ['', [Validators.required, usernamePattern], usernameFree(inject(Profiles))],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, strongPassword]],
    rules: [false, mustAccept],
  });
  protected readonly progress = formProgress(this.form);
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly sentTo = signal('');
  protected readonly error = fieldError;

  protected async create(): Promise<void> {
    this.busy.set(true);
    this.problem.set('');
    try {
      if (!(await canSubmit(this.form))) {
        this.form.markAllAsTouched();
        return;
      }
      const { displayName, username, email, password } = this.form.getRawValue();
      const isInside = await this.session.signUp({
        email,
        password,
        username,
        displayName: displayName.trim(),
        rulesVersion: RULES_VERSION,
      });
      if (isInside) {
        await this.router.navigateByUrl(safeReturnPath(this.voltar()));
      } else {
        this.sentTo.set(email);
      }
    } catch (error) {
      this.problem.set(toAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
