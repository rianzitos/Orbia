import { Component, computed, effect, inject, input, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import { Images } from '../../core/images';
import type { Community } from '../../core/models';
import { CommunityGlyph } from '../../shared/community-glyph';
import { slugify } from '../../shared/format';
import { Loader } from '../../shared/loader';
import { Notice } from '../../shared/notice';
import { Toasts } from '../../shared/toasts';
import { SLUG_PATTERN, fieldError, trimmedMin } from '../../shared/validators';
import { Communities, type CommunityEdit, type Look, type Picture } from './communities';
import { CommunityLook } from './community-look';

/** Criar (sem :slug na URL) ou editar (com :slug) uma comunidade. */
@Component({
  selector: 'app-community-form-page',
  imports: [ReactiveFormsModule, RouterLink, CommunityGlyph, CommunityLook, Loader, Notice],
  template: `
    <div class="page-column">
      @if (existing.error()) {
        <app-notice heading="Não deu para abrir esta comunidade" [text]="loadProblem()">
          <a routerLink="/comunidades" class="btn btn-line">Explorar comunidades</a>
        </app-notice>
      } @else if (existing.isLoading()) {
        <app-loader />
      } @else if (existing.hasValue() && !canEdit()) {
        <app-notice heading="Só a moderação edita esta comunidade">
          <a [routerLink]="['/c', slug()]" class="btn btn-line">Voltar para a comunidade</a>
        </app-notice>
      } @else {
        <div class="flex items-center gap-5">
          <app-community-glyph
            class="glyph"
            [slug]="preview()"
            [color]="look().color"
            [preview]="look().icon?.url ?? null"
            [weight]="2.4"
          />
          <div>
            <h1 class="text-2xl">{{ slug() ? 'Editar comunidade' : 'Criar comunidade' }}</h1>
            @if (!slug()) {
              <p class="mt-1 text-sm text-soft">
                O símbolo é desenhado a partir do endereço. Cada um é único.
              </p>
            }
          </div>
        </div>

        <form [formGroup]="form" (ngSubmit)="save()" class="mt-8 grid gap-6">
          <div class="field">
            <label for="name">Nome</label>
            <input
              id="name"
              class="input"
              formControlName="name"
              maxlength="40"
              autocomplete="off"
            />
            @if (error(form.controls.name); as text) {
              <p class="field-error">{{ text }}</p>
            }
          </div>

          @if (!slug()) {
            <div class="field">
              <label for="slug">Endereço</label>
              <div class="address">
                <span aria-hidden="true">/c/</span>
                <input
                  id="slug"
                  class="input"
                  formControlName="slug"
                  maxlength="32"
                  autocomplete="off"
                  autocapitalize="none"
                  spellcheck="false"
                />
              </div>
              @if (error(form.controls.slug); as text) {
                <p class="field-error">{{ text }}</p>
              } @else {
                <p class="field-hint">Letras minúsculas, números e hífen. Não muda depois.</p>
              }
            </div>
          }

          <div class="field">
            <label for="description">Sobre o que é</label>
            <textarea
              id="description"
              class="input"
              rows="3"
              maxlength="300"
              formControlName="description"
            ></textarea>
            @if (error(form.controls.description); as text) {
              <p class="field-error">{{ text }}</p>
            }
          </div>

          <div class="field">
            <label for="rules">Regras (opcional)</label>
            <textarea
              id="rules"
              class="input"
              rows="5"
              maxlength="4000"
              formControlName="rules"
              placeholder="- Uma regra por linha"
            ></textarea>
            <p class="field-hint">
              Aceita Markdown. As
              <a class="link" href="/regras" target="_blank"
                >regras da ORBIA<span class="sr-only"> (abre em outra aba)</span></a
              >
              já valem, então escreva só o que é próprio daqui.
            </p>
          </div>

          <app-community-look
            class="mt-4"
            [slug]="preview()"
            [members]="existing.hasValue() ? existing.value().member_count : 1"
            [(look)]="look"
          />

          @if (problem()) {
            <p class="field-error" role="alert">{{ problem() }}</p>
          }
          <div class="flex gap-2">
            <button type="submit" class="btn btn-action" [disabled]="busy()">
              {{ slug() ? 'Salvar alterações' : 'Criar comunidade' }}
            </button>
            <a class="btn btn-bare" [routerLink]="slug() ? ['/c', slug()] : ['/comunidades']"
              >Cancelar</a
            >
          </div>
        </form>
      }
    </div>
  `,
  styles: `
    .glyph {
      width: 4.5rem;
    }
    .address {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      color: var(--soft);
    }
  `,
})
export class CommunityFormPage {
  private readonly communities = inject(Communities);
  private readonly images = inject(Images);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly slug = input<string>();

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, trimmedMin(3), Validators.maxLength(40)]],
    slug: ['', [Validators.required, trimmedMin(3), Validators.pattern(SLUG_PATTERN)]],
    description: ['', [Validators.required, trimmedMin(10), Validators.maxLength(300)]],
    rules: ['', Validators.maxLength(4000)],
  });

  protected readonly existing = resource({
    params: () => this.slug(),
    loader: ({ params: slug }) => this.communities.bySlug(slug),
  });
  protected readonly canEdit = computed(() => {
    const community = this.existing.hasValue() ? this.existing.value() : undefined;
    return (
      community !== undefined &&
      (this.communities.isLoadingMine() || this.communities.canModerate(community.id))
    );
  });
  protected readonly loadProblem = computed(() => toAppError(this.existing.error()).message);

  // Formulários reativos avisam mudanças por Observable; toSignal traz isso para o mundo
  // dos signals, para o símbolo se redesenhar enquanto a pessoa digita.
  private readonly typedSlug = toSignal(this.form.controls.slug.valueChanges, { initialValue: '' });
  protected readonly preview = computed(() => this.slug() ?? (this.typedSlug() || 'orbia'));

  protected readonly look = signal<Look>({ color: null, banner: null, icon: null });

  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly error = fieldError;

  constructor() {
    // O endereço acompanha o nome até a pessoa mexer nele por conta própria.
    this.form.controls.name.valueChanges.subscribe((name) => {
      if (this.form.controls.slug.pristine) {
        this.form.controls.slug.setValue(slugify(name));
      }
    });

    effect(() => {
      if (this.existing.hasValue()) {
        const { name, slug, description, rules, color, banner_path, icon_path } =
          this.existing.value();
        this.form.setValue({ name, slug, description, rules });
        this.look.set({ color, banner: this.saved(banner_path), icon: this.saved(icon_path) });
      }
    });
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { slug, ...value } = this.form.getRawValue();
    const data = {
      ...value,
      name: value.name.trim(),
      description: value.description.trim(),
      color: this.look().color,
    };
    this.busy.set(true);
    this.problem.set('');
    try {
      if (this.existing.hasValue()) {
        await this.saveChanges(this.existing.value(), data);
        this.toasts.ok('Alterações salvas.');
      } else {
        const id = await this.communities.create({ ...data, slug });
        this.toasts.ok('Comunidade criada.');
        await this.addPictures(id);
      }
      await this.router.navigate(['/c', slug]);
    } catch (error) {
      const failure = toAppError(error);
      if (failure.kind === 'duplicate') {
        this.form.controls.slug.setErrors({ server: failure.message });
        this.form.controls.slug.markAsTouched();
      } else {
        this.problem.set(failure.message);
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async saveChanges(community: Community, data: CommunityEdit): Promise<void> {
    const pictures = await this.communities.upload(community.id, this.look());
    await this.communities.update(community.id, { ...data, ...pictures });

    const inUse = Object.values(pictures);
    const replaced = [community.banner_path, community.icon_path]
      .filter((path) => path !== null)
      .filter((path) => !inUse.includes(path));
    void this.images.discard('community-images', replaced);
  }

  /**
   * As imagens de uma comunidade nova só sobem depois de ela existir. Se falhar aqui, criar de
   * novo daria "endereço repetido", então a pessoa segue para a comunidade e é avisada.
   */
  private async addPictures(id: string): Promise<void> {
    const { banner, icon } = this.look();
    if (!banner && !icon) {
      return;
    }
    try {
      await this.communities.update(id, await this.communities.upload(id, this.look()));
    } catch (error) {
      this.toasts.error(error);
    }
  }

  private saved(path: string | null): Picture | null {
    return path ? { path, url: this.images.url('community-images', path) } : null;
  }
}
