import { Component, inject, resource, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import { Session } from '../../core/session';
import { DELETED_PERSON } from '../../shared/author-name';
import { CommunityGlyph } from '../../shared/community-glyph';
import { Toasts } from '../../shared/toasts';
import { Communities } from '../communities/communities';
import { AccountRemoval } from './account-removal';

@Component({
  selector: 'app-delete-account-page',
  imports: [ReactiveFormsModule, RouterLink, CommunityGlyph],
  template: `
    <div class="page-column">
      <h1 class="text-2xl">Excluir a conta</h1>
      <p class="mt-3 max-w-prose text-soft">
        Seu perfil, sua foto, seu e-mail e seus votos são apagados na hora. Não dá para desfazer.
      </p>

      <form [formGroup]="form" (ngSubmit)="remove()" class="mt-8 grid gap-9">
        <fieldset>
          <legend class="font-display text-lg font-extrabold tracking-tight">
            E o que você já publicou?
          </legend>
          <label class="choice">
            <input type="radio" formControlName="erase" [value]="false" />
            <span>
              <strong>Deixar no ar, sem o meu nome</strong>
              <span class="hint">
                As conversas continuam inteiras, assinadas por “{{ deletedPerson }}”. Depois disso,
                nem você consegue editar ou apagar.
              </span>
            </span>
          </label>
          <label class="choice">
            <input type="radio" formControlName="erase" [value]="true" />
            <span>
              <strong>Apagar tudo</strong>
              <span class="hint">
                Somem seus textos, imagens e tier lists. Onde outras pessoas responderam, fica um
                aviso no lugar, para a conversa delas não sumir junto.
              </span>
            </span>
          </label>
        </fieldset>

        @if (succession.hasValue() && succession.value().length > 0) {
          <section aria-labelledby="succession-heading">
            <h2 id="succession-heading" class="text-lg">Quem fica com as suas comunidades</h2>
            <ul class="mt-3 grid gap-4">
              @for (community of succession.value(); track community.slug) {
                <li class="flex gap-3">
                  @let known = communities.known(community.slug);
                  <app-community-glyph
                    [slug]="community.slug"
                    [color]="known?.color ?? null"
                    [icon]="known?.icon_path ?? null"
                  />
                  <p class="min-w-0 [overflow-wrap:anywhere]">
                    <strong>{{ community.name }}</strong>
                    @if (community.heir) {
                      passa para {{ community.heir }}.
                    } @else {
                      não tem mais ninguém. Com publicações, fica para a próxima pessoa que entrar.
                      Vazia, é apagada.
                    }
                  </p>
                </li>
              }
            </ul>
            <p class="mt-4 text-sm text-soft">
              A vez é de quem modera. Se ninguém modera, de quem participa há mais tempo. Para
              escolher outra pessoa, mude a moderação antes.
            </p>
          </section>
        }

        <div class="field">
          <label for="password">Sua senha, para confirmar</label>
          <input
            id="password"
            type="password"
            class="input"
            formControlName="password"
            autocomplete="current-password"
          />
          @if (problem()) {
            <p class="field-error" role="alert">{{ problem() }}</p>
          }
        </div>

        <div class="flex flex-wrap gap-2">
          <button type="submit" class="btn btn-danger" [disabled]="form.invalid || busy()">
            {{ busy() ? 'Excluindo…' : 'Excluir minha conta' }}
          </button>
          <a class="btn btn-bare" routerLink="/conta">Voltar</a>
        </div>
      </form>
    </div>
  `,
  styles: `
    .choice {
      display: grid;
      grid-template-columns: 1.25rem minmax(0, 1fr);
      gap: 0.875rem;
      max-width: 40rem;
      margin-top: 1rem;
      cursor: pointer;
    }
    .choice input {
      width: 1.25rem;
      height: 1.25rem;
      margin-top: 0.1875rem;
      accent-color: var(--action);
    }
    .hint {
      display: block;
      margin-top: 0.125rem;
      color: var(--soft);
    }
  `,
})
export class DeleteAccountPage {
  private readonly removal = inject(AccountRemoval);
  protected readonly communities = inject(Communities);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  protected readonly deletedPerson = DELETED_PERSON;
  protected readonly busy = signal(false);
  protected readonly problem = signal('');

  protected readonly form = inject(FormBuilder).nonNullable.group({
    erase: [false],
    password: ['', Validators.required],
  });

  protected readonly succession = resource({
    params: () => this.session.userId() ?? undefined,
    loader: () => this.removal.succession(),
  });

  protected async remove(): Promise<void> {
    if (this.form.invalid || this.busy()) {
      return;
    }
    const { password, erase } = this.form.getRawValue();
    this.busy.set(true);
    this.problem.set('');
    try {
      await this.removal.remove(password, erase);
      await this.router.navigateByUrl('/');
      this.toasts.ok('Sua conta foi excluída.');
    } catch (error) {
      this.problem.set(toAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
