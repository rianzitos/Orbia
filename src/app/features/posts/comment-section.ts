import { Component, computed, inject, input, resource } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import { Session } from '../../core/session';
import { plural } from '../../shared/format';
import { Loader } from '../../shared/loader';
import { Notice } from '../../shared/notice';
import { CommentForm } from './comment-form';
import { CommentItem } from './comment-item';
import { Comments, buildThread } from './comments';

@Component({
  selector: 'app-comment-section',
  imports: [CommentForm, CommentItem, Loader, Notice, RouterLink],
  template: `
    <section aria-labelledby="comments-heading">
      <h2 id="comments-heading" class="text-xl">{{ heading() }}</h2>

      @if (!isOpen()) {
        <p class="mt-3 text-soft">A conversa está fechada.</p>
      } @else if (session.isSignedIn()) {
        <app-comment-form class="mt-4 block" [postId]="postId()" (saved)="comments.reload()" />
      } @else {
        <p class="mt-3 text-soft">
          <a class="link" routerLink="/entrar" [queryParams]="{ voltar: router.url }"
            >Entre na sua conta</a
          >
          para participar da conversa.
        </p>
      }

      @if (comments.error()) {
        <app-notice
          heading="Os comentários não carregaram"
          [text]="problem()"
          [retryable]="true"
          (retry)="comments.reload()"
        />
      } @else if (comments.hasValue()) {
        <ol class="mt-6">
          @for (comment of thread(); track comment.id) {
            <li>
              <app-comment-item
                [comment]="comment"
                [postId]="postId()"
                [communityId]="communityId()"
                [canReply]="isOpen()"
                (changed)="comments.reload()"
              />
            </li>
          }
        </ol>
      } @else {
        <app-loader label="Carregando comentários" />
      }
    </section>
  `,
})
export class CommentSection {
  private readonly source = inject(Comments);
  protected readonly session = inject(Session);
  protected readonly router = inject(Router);

  readonly postId = input.required<string>();
  readonly communityId = input.required<string>();
  readonly isOpen = input(true);

  protected readonly comments = resource({
    params: () => this.postId(),
    loader: ({ params: id }) => this.source.forPost(id),
  });
  protected readonly thread = computed(() =>
    this.comments.hasValue() ? buildThread(this.comments.value()) : [],
  );
  protected readonly heading = computed(() => {
    const visible = (this.comments.hasValue() ? this.comments.value() : []).filter(
      (comment) => !comment.deleted_at && !comment.removed_at,
    ).length;
    return visible === 0 ? 'Comentários' : plural(visible, 'comentário');
  });
  protected readonly problem = computed(() => toAppError(this.comments.error()).message);
}
