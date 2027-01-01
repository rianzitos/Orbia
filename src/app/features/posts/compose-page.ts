import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import type { HasDraft } from '../../core/guards';
import { Images, type StoredImage } from '../../core/images';
import type { PostType } from '../../core/models';
import { Session } from '../../core/session';
import { plural } from '../../shared/format';
import { inParallel } from '../../shared/in-parallel';
import { Loader } from '../../shared/loader';
import { MarkdownText } from '../../shared/markdown-text';
import { Notice } from '../../shared/notice';
import { Toasts } from '../../shared/toasts';
import { fieldError, trimmedMin } from '../../shared/validators';
import { Communities } from '../communities/communities';
import { JoinButton } from '../communities/join-button';
import { OrbitFigure } from '../tier-lists/orbit-figure';
import { TierDraft } from '../tier-lists/tier-draft';
import { TierEditor } from '../tier-lists/tier-editor';
import { ImageField } from './image-field';
import { Posts } from './posts';

/** Cópias de imagem ao mesmo tempo. Podem ser muitas: quem trabalha é o servidor. */
const COPIES_AT_ONCE = 6;

const TYPES: readonly { type: PostType; label: string }[] = [
  { type: 'text', label: 'Texto' },
  { type: 'image', label: 'Imagem' },
  { type: 'tier_list', label: 'Tier list' },
];

/** Publicar algo novo (/publicar) ou editar o que já existe (/p/:id/editar). */
@Component({
  selector: 'app-compose-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    Loader,
    Notice,
    MarkdownText,
    ImageField,
    TierEditor,
    OrbitFigure,
    JoinButton,
  ],
  template: `
    @if (existing.error()) {
      <div class="page-column">
        <app-notice heading="Não deu para abrir esta publicação" [text]="loadProblem()">
          <a routerLink="/" class="btn btn-line">Ver o feed</a>
        </app-notice>
      </div>
    } @else if (originGone()) {
      <div class="page-column">
        <app-notice
          heading="A tier list original não está mais aqui"
          text="Ela pode ter sido excluída ou removida. Você ainda pode montar a sua do zero."
        >
          <a routerLink="/publicar" class="btn btn-action">Montar do zero</a>
        </app-notice>
      </div>
    } @else if (origin.error()) {
      <div class="page-column">
        <app-notice
          heading="A tier list original não carregou"
          [text]="originProblem()"
          [retryable]="true"
          (retry)="origin.reload()"
        />
      </div>
    } @else if ((id() && !existing.hasValue()) || (from() && !origin.hasValue())) {
      <app-loader label="Carregando publicação" />
    } @else if (id() && !canEdit()) {
      <div class="page-column">
        <app-notice heading="Só quem publicou pode editar">
          <a [routerLink]="['/p', id()]" class="btn btn-line">Voltar para a publicação</a>
        </app-notice>
      </div>
    } @else if (!id() && !communities.isLoadingMine() && communities.mine().length === 0) {
      <div class="page-column">
        @if (originCommunity(); as community) {
          <app-notice
            [heading]="'Participe de ' + community.name + ' para fazer a sua'"
            text="As publicações moram dentro de comunidades, e a tier list original está nesta."
          >
            <app-join-button [community]="community" />
          </app-notice>
        } @else {
          <app-notice
            heading="Primeiro, encontre uma comunidade"
            text="As publicações moram dentro de comunidades. Participe de uma para publicar nela."
          >
            <a routerLink="/comunidades" class="btn btn-action">Explorar comunidades</a>
          </app-notice>
        }
      </div>
    } @else {
      <form
        class="page"
        [class.wide]="type() === 'tier_list'"
        [formGroup]="form"
        (ngSubmit)="save()"
      >
        <div class="main">
          <h1 class="text-2xl">{{ heading() }}</h1>

          @if (from() && origin.value(); as source) {
            <p class="mt-3 max-w-prose text-soft">
              A partir da
              <a class="link" [routerLink]="['/p', source.id]"
                >tier list de {{ source.author_name }}</a
              >. As categorias são as mesmas, e os itens esperam você classificar.
            </p>
          } @else if (!id()) {
            <div class="types mt-5" role="group" aria-label="Tipo de publicação">
              @for (option of types; track option.type) {
                <button
                  type="button"
                  class="btn"
                  [attr.aria-pressed]="type() === option.type"
                  (click)="type.set(option.type)"
                >
                  {{ option.label }}
                </button>
              }
            </div>
          }

          @if (!id()) {
            <div class="field mt-6">
              <label for="community">Comunidade</label>
              <select id="community" class="input" formControlName="communityId">
                <option value="" disabled>Escolha onde publicar</option>
                @for (item of communities.mine(); track item.community.id) {
                  <option [value]="item.community.id">{{ item.community.name }}</option>
                }
              </select>
              @if (error(form.controls.communityId); as text) {
                <p class="field-error">{{ text }}</p>
              }
              @if (originCommunity(); as community) {
                @if (!communities.roleIn(community.id)) {
                  <div class="invite">
                    <p>
                      A original está em {{ community.name }}. Participe para publicar lá também.
                    </p>
                    <app-join-button
                      [community]="community"
                      (changed)="form.controls.communityId.setValue(community.id)"
                    />
                  </div>
                }
              }
            </div>
          }

          <div class="field mt-6">
            <label for="title">Título</label>
            <input
              id="title"
              class="input title"
              formControlName="title"
              maxlength="140"
              autocomplete="off"
            />
            @if (error(form.controls.title); as text) {
              <p class="field-error">{{ text }}</p>
            }
          </div>

          @switch (type()) {
            @case ('image') {
              @if (!id()) {
                <app-image-field
                  class="mt-6 block"
                  [error]="imageError()"
                  (chosen)="chooseImage($event)"
                />
              }
              <div class="field mt-6">
                <label for="alt">Descrição da imagem (opcional)</label>
                <input
                  id="alt"
                  class="input"
                  formControlName="alt"
                  maxlength="300"
                  autocomplete="off"
                />
                <p class="field-hint">Para quem não enxerga a imagem. Diga o que aparece nela.</p>
              </div>
            }
            @case ('tier_list') {
              <app-tier-editor class="mt-6 block" [draft]="tierList" />
            }
          }

          <div class="field mt-6">
            <div class="flex items-end justify-between">
              <label for="body" class="text-sm font-semibold">{{
                type() === 'text' ? 'Texto' : 'Seu comentário (opcional)'
              }}</label>
              <button
                type="button"
                class="btn btn-bare -my-1 !min-h-9"
                (click)="isPreviewing.set(!isPreviewing())"
              >
                {{ isPreviewing() ? 'Continuar escrevendo' : 'Ver como fica' }}
              </button>
            </div>
            @if (isPreviewing()) {
              <div class="preview">
                @if (form.controls.body.value.trim()) {
                  <app-markdown-text [text]="form.controls.body.value" />
                } @else {
                  <p class="text-soft">Nada escrito ainda.</p>
                }
              </div>
            } @else {
              <textarea
                id="body"
                class="input"
                [rows]="type() === 'text' ? 12 : 4"
                maxlength="20000"
                formControlName="body"
              ></textarea>
            }
            @if (error(form.controls.body); as text) {
              <p class="field-error">{{ text }}</p>
            } @else {
              <p class="field-hint">
                Aceita Markdown: **negrito**, _itálico_, [link](https://...), listas com -.
              </p>
            }
          </div>

          @if (problem()) {
            <p class="field-error mt-5" role="alert">{{ problem() }}</p>
          }
          <div class="mt-6 flex items-center gap-2">
            <button type="submit" class="btn btn-action" [disabled]="busy()">
              {{ id() ? 'Salvar alterações' : 'Publicar' }}
            </button>
            <a class="btn btn-bare" [routerLink]="wayBack()">Cancelar</a>
          </div>
          <p class="field-hint mt-2" role="status">
            {{ isCopying() ? 'Copiando as imagens para a sua publicação…' : '' }}
          </p>
        </div>

        @if (type() === 'tier_list') {
          <aside aria-label="Como vai ficar">
            <app-orbit-figure [tiers]="tierList.tiers()" [minHeight]="420" [maxPerRing]="14" />
            <p class="mt-2 text-sm text-soft">
              Assim ela aparece no feed. Quanto mais perto do centro, melhor.
            </p>
          </aside>
        }
      </form>
    }
  `,
  styleUrl: './compose-page.css',
})
export class ComposePage implements HasDraft {
  private readonly posts = inject(Posts);
  private readonly images = inject(Images);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly communities = inject(Communities);

  /** Vem da URL ao editar. */
  readonly id = input<string>();
  /** ?em=endereco: comunidade já escolhida. */
  readonly em = input<string>();
  /** ?de=id: fazer a própria versão da tier list de outra pessoa. */
  readonly de = input<string>();

  protected readonly types = TYPES;
  protected readonly type = signal<PostType>('text');
  protected readonly tierList = new TierDraft();
  protected readonly isPreviewing = signal(false);
  protected readonly busy = signal(false);
  protected readonly isCopying = signal(false);
  protected readonly problem = signal('');
  protected readonly imageError = signal('');
  protected readonly error = fieldError;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    communityId: ['', Validators.required],
    title: ['', [Validators.required, trimmedMin(3), Validators.maxLength(140)]],
    body: ['', Validators.maxLength(20000)],
    alt: ['', Validators.maxLength(300)],
  });

  protected readonly existing = resource({
    params: () => this.id(),
    loader: ({ params: id }) => this.posts.byId(id),
  });
  protected readonly canEdit = computed(
    () => this.existing.hasValue() && this.existing.value().author_id === this.session.userId(),
  );
  protected readonly loadProblem = computed(() => toAppError(this.existing.error()).message);

  protected readonly from = computed(() => (this.id() ? undefined : this.de()));
  protected readonly origin = resource({
    params: () => this.from(),
    loader: ({ params: id }) => this.posts.byId(id),
  });
  protected readonly originGone = computed(() =>
    this.origin.hasValue()
      ? this.origin.value().type !== 'tier_list'
      : toAppError(this.origin.error()).kind === 'not-found',
  );
  protected readonly originProblem = computed(() => toAppError(this.origin.error()).message);
  protected readonly originCommunity = computed(() => {
    const source = this.origin.hasValue() ? this.origin.value() : null;
    return source && { id: source.community_id, name: source.community_name };
  });

  protected readonly heading = computed(() => {
    if (this.id()) {
      return 'Editar publicação';
    }
    return this.from() ? 'Fazer a minha versão' : 'Publicar';
  });
  protected readonly wayBack = computed(() => {
    const post = this.id() ?? this.from();
    return post ? ['/p', post] : ['/'];
  });

  // O id nasce aqui, e não no banco: tentar de novo depois de uma falha de rede reenvia o
  // mesmo id, então a publicação nunca sai em dobro.
  private readonly draftId = crypto.randomUUID();
  private image: File | null = null;
  private uploaded: StoredImage | null = null;
  private originId: string | undefined;
  private isSaved = false;

  constructor() {
    const community = toSignal(this.form.controls.communityId.valueChanges, { initialValue: '' });
    effect(() => {
      const slug =
        this.em() ?? (this.origin.hasValue() ? this.origin.value().community_slug : null);
      const wanted = this.communities.mine().find((item) => item.community.slug === slug);
      if (wanted && !community()) {
        this.form.controls.communityId.setValue(wanted.community.id);
      }
    });

    // Texto é obrigatório só na publicação de texto.
    effect(() => {
      const body = this.form.controls.body;
      if (this.type() === 'text') {
        body.addValidators(needsText);
      } else {
        body.removeValidators(needsText);
      }
      body.updateValueAndValidity();
    });

    effect(() => {
      if (this.existing.hasValue()) {
        const post = this.existing.value();
        this.type.set(post.type);
        this.form.setValue({
          communityId: post.community_id,
          title: post.title,
          body: post.body,
          alt: post.image_alt,
        });
        // Sem untracked, o efeito passaria a depender do rascunho: cada item movido o
        // dispararia de novo e o rascunho voltaria ao que está publicado.
        untracked(() => this.tierList.load(post.tiers ?? [], post.pool));
      }
    });

    effect(() => {
      if (this.origin.hasValue() && !this.originGone()) {
        const source = this.origin.value();
        this.originId = source.id;
        this.type.set('tier_list');
        this.form.controls.title.setValue(source.title);
        untracked(() => this.tierList.startFrom(source.tiers ?? [], source.pool));
      }
    });

    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.problem.set(''));
    inject(DestroyRef).onDestroy(() => this.discardLeftovers());
  }

  hasUnsavedWork(): boolean {
    return !this.isSaved && (this.form.dirty || this.image !== null || this.tierList.isTouched());
  }

  protected chooseImage(file: File): void {
    this.discardUploaded();
    this.image = file;
    this.imageError.set('');
  }

  protected async save(): Promise<void> {
    const listProblem = this.type() === 'tier_list' ? this.tierList.problem() : null;
    const missesImage = this.type() === 'image' && !this.id() && !this.image;
    this.imageError.set(missesImage ? 'Escolha uma imagem para publicar.' : '');
    this.form.markAllAsTouched();
    if (this.form.invalid || missesImage || listProblem) {
      this.isPreviewing.set(false);
      this.problem.set(listProblem ?? '');
      return;
    }

    this.busy.set(true);
    this.problem.set('');
    try {
      await this.adoptImages();
      if (this.tierList.isClosed()) {
        return; // a pessoa desistiu e saiu enquanto as imagens eram copiadas
      }
      const id = await this.send();
      this.isSaved = true;
      this.toasts.ok(this.id() ? 'Alterações salvas.' : 'Publicado.');
      await this.router.navigate(['/p', id]);
    } catch (error) {
      this.problem.set(toAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  private async send(): Promise<string> {
    const { communityId, title, body, alt } = this.form.getRawValue();
    const id = this.id() ?? this.draftId;
    const post = { id, communityId, title: title.trim(), body: body.trim() };

    if (this.type() === 'tier_list') {
      await this.posts.saveTierList({
        ...post,
        ...this.tierList.snapshot(),
        originId: this.originId,
      });
    } else if (this.id()) {
      await this.posts.update(id, { title: post.title, body: post.body, image_alt: alt.trim() });
    } else if (this.type() === 'image' && this.image) {
      // Se publicar falhar depois do envio, a próxima tentativa reaproveita a imagem.
      this.uploaded ??= await this.images.uploadPostImage(this.image);
      await this.posts.createImage({ ...post, image: this.uploaded, alt: alt.trim() });
    } else {
      await this.posts.createText(post);
    }
    return id;
  }

  /**
   * A versão tem as próprias cópias das imagens: se a original for excluída, ela continua
   * inteira. Copia só agora, para não gastar espaço com quem desiste no meio.
   */
  private async adoptImages(): Promise<void> {
    const borrowed = this.tierList.borrowedPaths();
    if (borrowed.length === 0) {
      return;
    }
    let lost = 0;
    this.isCopying.set(true);
    try {
      await inParallel(borrowed, COPIES_AT_ONCE, async (path) => {
        if (this.tierList.isClosed()) {
          return;
        }
        const copy = await this.images.copy(path);
        this.tierList.adopt(path, copy);
        lost += copy ? 0 : 1;
        if (copy && this.tierList.isClosed()) {
          void this.images.discard('post-images', [copy]);
        }
      });
    } finally {
      this.isCopying.set(false);
    }
    if (lost > 0) {
      const what = plural(lost, 'imagem não existe', 'imagens não existem');
      this.toasts.ok(`${what} mais na original. No lugar, ficou o nome.`);
    }
  }

  /** Imagens que subiram mas não ficaram em nenhuma publicação. */
  private discardLeftovers(): void {
    if (!this.isSaved) {
      this.discardUploaded();
    }
    const published = this.existing.hasValue() ? this.existing.value() : undefined;
    const kept = this.isSaved
      ? this.tierList.snapshot()
      : { tiers: published?.tiers ?? [], pool: published?.pool ?? [] };
    void this.images.discard('post-images', this.tierList.leftoverPaths(kept));
    this.tierList.close();
  }

  private discardUploaded(): void {
    if (this.uploaded) {
      void this.images.discard('post-images', [this.uploaded.path]);
      this.uploaded = null;
    }
  }
}

const needsText = trimmedMin(1);
