import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import { ACCEPTED_IMAGES, Images } from '../../core/images';
import type { Person } from '../../core/models';
import { Session } from '../../core/session';
import { Avatar } from '../../shared/avatar';
import { Loader } from '../../shared/loader';
import { Notice } from '../../shared/notice';
import { Toasts } from '../../shared/toasts';
import { canSubmit, fieldError, trimmedMin, usernamePattern } from '../../shared/validators';
import { Profiles } from './profiles';
import { usernameFree } from './username-free';

@Component({
  selector: 'app-account-page',
  imports: [ReactiveFormsModule, RouterLink, Avatar, Loader, Notice],
  template: `
    <div class="page-column">
      <h1 class="text-2xl">Editar perfil</h1>
      @if (person(); as preview) {
        <div class="mt-6 flex items-center gap-5">
          <app-avatar class="photo" [person]="preview" />
          <div class="flex flex-wrap gap-1">
            <button type="button" class="btn btn-line" [disabled]="busy()" (click)="file.click()">
              {{ preview.avatar_path ? 'Trocar foto' : 'Colocar foto' }}
            </button>
            @if (preview.avatar_path) {
              <button
                type="button"
                class="btn btn-bare"
                [disabled]="busy()"
                (click)="setPhoto(null)"
              >
                Tirar foto
              </button>
            }
            <input
              #file
              type="file"
              class="hidden"
              [accept]="accept"
              (change)="setPhoto(file.files?.[0] ?? null, file)"
            />
          </div>
        </div>

        <form [formGroup]="form" (ngSubmit)="save()" class="mt-8 grid gap-6">
          <div class="field">
            <label for="display-name">Seu nome</label>
            <input
              id="display-name"
              class="input"
              formControlName="display_name"
              maxlength="50"
              autocomplete="name"
            />
            @if (error(form.controls.display_name); as text) {
              <p class="field-error">{{ text }}</p>
            }
          </div>
          <div class="field">
            <label for="username">Nome de usuário</label>
            <input
              id="username"
              class="input"
              formControlName="username"
              maxlength="24"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
            />
            @if (error(form.controls.username); as text) {
              <p class="field-error">{{ text }}</p>
            } @else {
              <p class="field-hint">
                Mudar o nome muda o endereço do seu perfil. Links antigos param de funcionar.
              </p>
            }
          </div>
          <div class="field">
            <label for="bio">Sobre você (opcional)</label>
            <textarea
              id="bio"
              class="input"
              rows="3"
              maxlength="280"
              formControlName="bio"
            ></textarea>
          </div>
          @if (problem()) {
            <p class="field-error" role="alert">{{ problem() }}</p>
          }
          <div class="flex gap-2">
            <button type="submit" class="btn btn-action" [disabled]="busy()">
              Salvar alterações
            </button>
            <a class="btn btn-bare" [routerLink]="['/u', preview.username]">Cancelar</a>
          </div>
        </form>

        <h2 class="mt-14 text-xl">Acesso</h2>
        <p class="mt-2 text-soft">
          Você entra com <strong class="text-ink">{{ session.email() }}</strong>. Só você vê este
          e-mail.
        </p>
        <a class="btn btn-line mt-4" routerLink="/nova-senha">Trocar senha</a>

        <h2 class="mt-14 text-xl">Sair de vez</h2>
        <p class="mt-2 max-w-prose text-soft">
          Você escolhe se o que publicou fica no ar sem o seu nome ou se some junto.
        </p>
        <a class="btn btn-line mt-4" routerLink="/conta/excluir">Excluir a conta</a>
      } @else if (session.profileFailed()) {
        <app-notice
          heading="Seu perfil não carregou"
          [text]="'Você entrou com ' + session.email() + ', mas o perfil desta conta não veio.'"
          [retryable]="true"
          (retry)="session.refreshProfile()"
        />
      } @else {
        <app-loader />
      }
    </div>
  `,
  styles: `
    .photo {
      width: 5rem;
    }
  `,
})
export class AccountPage {
  private readonly profiles = inject(Profiles);
  private readonly images = inject(Images);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  protected readonly session = inject(Session);

  protected readonly accept = ACCEPTED_IMAGES.join(',');
  protected readonly person = signal<Person | null>(null);
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly error = fieldError;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    display_name: ['', [Validators.required, trimmedMin(1), Validators.maxLength(50)]],
    username: [
      '',
      [Validators.required, usernamePattern],
      usernameFree(this.profiles, () => this.session.profile()?.username ?? ''),
    ],
    bio: ['', Validators.maxLength(280)],
  });

  constructor() {
    // Preenche o formulário quando o perfil chega. untracked: depois disso, a foto trocada
    // recarrega o perfil, e isso não pode apagar o que a pessoa está digitando.
    effect(() => {
      const profile = this.session.profile();
      if (profile && untracked(this.person) === null) {
        const { display_name, username, bio, avatar_path } = profile;
        this.person.set({ display_name, username, avatar_path });
        this.form.setValue({ display_name, username, bio });
      }
    });
  }

  /** A foto é salva na hora, sem esperar o formulário. */
  protected async setPhoto(file: File | null, field?: HTMLInputElement): Promise<void> {
    const profile = this.session.profile();
    if (field) {
      field.value = '';
    }
    if (!profile || (field && !file)) {
      return;
    }
    this.busy.set(true);
    try {
      const path = file ? await this.images.uploadAvatar(file) : null;
      const previous = this.person()?.avatar_path;
      const { username, display_name, bio } = profile;
      await this.profiles.update(profile.id, { username, display_name, bio, avatar_path: path });
      this.person.update((person) => person && { ...person, avatar_path: path });
      if (previous) {
        void this.images.discard('avatars', [previous]);
      }
      this.session.refreshProfile();
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async save(): Promise<void> {
    const profile = this.session.profile();
    this.busy.set(true);
    this.problem.set('');
    try {
      if (!profile || !(await canSubmit(this.form))) {
        this.form.markAllAsTouched();
        return;
      }
      const { display_name, username, bio } = this.form.getRawValue();
      await this.profiles.update(profile.id, {
        display_name: display_name.trim(),
        username,
        bio: bio.trim(),
        avatar_path: this.person()?.avatar_path ?? null,
      });
      this.session.refreshProfile();
      this.toasts.ok('Alterações salvas.');
      await this.router.navigate(['/u', username]);
    } catch (error) {
      this.problem.set(toAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
