import {
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { toAppError } from '../../core/errors';
import { fieldError, trimmedMin } from '../../shared/validators';
import { Comments } from './comments';

/** Escreve um comentário novo, uma resposta (parentId) ou edita um existente (editing). */
@Component({
  selector: 'app-comment-form',
  imports: [ReactiveFormsModule],
  template: `
    <form (submit)="save($event)">
      <textarea
        #box
        class="input"
        [rows]="compact() ? 2 : 3"
        maxlength="5000"
        [attr.aria-label]="label()"
        [placeholder]="label()"
        [formControl]="body"
        (keydown.control.enter)="save($event)"
        (keydown.meta.enter)="save($event)"
      ></textarea>
      @if (problem() || error(body); as text) {
        <p class="field-error mt-1" role="alert">{{ text }}</p>
      }
      <div class="mt-2 flex items-center gap-1">
        <button type="submit" class="btn btn-action" [disabled]="busy()">{{ action() }}</button>
        @if (compact()) {
          <button type="button" class="btn btn-bare" (click)="cancelled.emit()">Cancelar</button>
        }
      </div>
    </form>
  `,
})
export class CommentForm {
  private readonly comments = inject(Comments);
  private readonly box = viewChild.required<ElementRef<HTMLTextAreaElement>>('box');

  readonly postId = input.required<string>();
  readonly parentId = input<string | null>(null);
  readonly editing = input<{ id: string; body: string } | null>(null);
  readonly label = input('Escreva um comentário');
  readonly action = input('Comentar');
  readonly compact = input(false);

  readonly saved = output<void>();
  readonly cancelled = output<void>();

  protected readonly body = new FormControl('', {
    nonNullable: true,
    validators: [trimmedMin(1), Validators.maxLength(5000)],
  });
  protected readonly busy = signal(false);
  protected readonly problem = signal('');
  protected readonly error = fieldError;

  // Um id por rascunho: reenviar depois de uma queda de rede não duplica o comentário.
  private draftId = crypto.randomUUID();

  constructor() {
    afterNextRender(() => {
      const editing = this.editing();
      if (editing) {
        this.body.setValue(editing.body);
      }
      if (this.compact()) {
        this.box().nativeElement.focus();
      }
    });
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    if (this.body.invalid) {
      this.body.markAsTouched();
      return;
    }
    this.busy.set(true);
    this.problem.set('');
    const body = this.body.value.trim();
    try {
      const editing = this.editing();
      await (editing
        ? this.comments.edit(editing.id, body)
        : this.comments.add({
            id: this.draftId,
            postId: this.postId(),
            parentId: this.parentId(),
            body,
          }));
      this.draftId = crypto.randomUUID();
      this.body.reset();
      this.saved.emit();
    } catch (error) {
      this.problem.set(toAppError(error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
