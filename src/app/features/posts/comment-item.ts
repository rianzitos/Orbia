import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import {
  LucideEllipsis,
  LucideFlag,
  LucidePencil,
  LucideShield,
  LucideTrash2,
} from '@lucide/angular';
import { Session } from '../../core/session';
import { AuthorName, DELETED_PERSON } from '../../shared/author-name';
import { Avatar } from '../../shared/avatar';
import { Confirm } from '../../shared/confirm';
import { MarkdownText } from '../../shared/markdown-text';
import { TimeAgo } from '../../shared/time-ago';
import { Toasts } from '../../shared/toasts';
import { Communities } from '../communities/communities';
import { ContentDialogs } from '../moderation/content-dialogs';
import { CommentForm } from './comment-form';
import { type CommentNode, Comments } from './comments';

/** Um comentário e, dentro dele, as respostas: o componente usa a si mesmo. */
@Component({
  selector: 'app-comment-item',
  imports: [
    AuthorName,
    Avatar,
    TimeAgo,
    MarkdownText,
    CommentForm,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    LucideEllipsis,
    LucideFlag,
    LucidePencil,
    LucideShield,
    LucideTrash2,
  ],
  template: `
    <article [id]="'comentario-' + comment().id" [class.answered]="comment().replies.length > 0">
      @if (isGone()) {
        <app-avatar [person]="null" />
        <p class="py-1 text-sm text-soft">
          {{
            comment().removed_at
              ? 'Comentário removido pela moderação.'
              : 'Comentário apagado por quem escreveu.'
          }}
        </p>
      } @else {
        <app-avatar [person]="comment().author" />
        <div class="min-w-0">
          <p class="flex flex-wrap items-baseline gap-x-2 pt-1 text-sm">
            <app-author-name
              class="font-bold"
              [username]="comment().author?.username"
              [name]="authorName()"
            />
            <span class="text-soft"
              ><app-time-ago [date]="comment().created_at" />
              @if (comment().updated_at) {
                (editado)
              }
            </span>
          </p>

          @if (mode() === 'edit') {
            <app-comment-form
              class="mt-2 block"
              label="Editar comentário"
              action="Salvar"
              [compact]="true"
              [postId]="postId()"
              [editing]="comment()"
              (saved)="finish()"
              (cancelled)="mode.set('read')"
            />
          } @else {
            <app-markdown-text class="mt-1 block" [text]="comment().body" />
            <div class="-ml-3 flex items-center">
              @if (canReply() && session.isSignedIn()) {
                <button type="button" class="btn btn-bare" (click)="mode.set('reply')">
                  Responder
                </button>
              }
              @if (session.isSignedIn()) {
                <button
                  type="button"
                  class="btn btn-bare btn-round"
                  [cdkMenuTriggerFor]="menu"
                  [attr.aria-label]="'Mais ações no comentário de ' + authorName()"
                >
                  <svg lucideEllipsis aria-hidden="true"></svg>
                </button>
              }
            </div>
          }

          @if (mode() === 'reply') {
            <app-comment-form
              class="mb-3 block"
              [label]="'Responder a ' + authorName()"
              action="Responder"
              [compact]="true"
              [postId]="postId()"
              [parentId]="comment().id"
              (saved)="finish()"
              (cancelled)="mode.set('read')"
            />
          }
        </div>
      }
    </article>

    @if (comment().replies.length > 0) {
      <ol class="replies">
        @for (reply of comment().replies; track reply.id) {
          <li>
            <app-comment-item
              [comment]="reply"
              [postId]="postId()"
              [communityId]="communityId()"
              [canReply]="canReply()"
              (changed)="changed.emit()"
            />
          </li>
        }
      </ol>
    }

    <ng-template #menu>
      <div class="menu" cdkMenu>
        @if (isMine()) {
          <button
            type="button"
            cdkMenuItem
            class="menu-item"
            (cdkMenuItemTriggered)="mode.set('edit')"
          >
            <svg lucidePencil aria-hidden="true"></svg> Editar
          </button>
          <button type="button" cdkMenuItem class="menu-item" (cdkMenuItemTriggered)="remove()">
            <svg lucideTrash2 aria-hidden="true"></svg> Apagar
          </button>
        } @else {
          <button type="button" cdkMenuItem class="menu-item" (cdkMenuItemTriggered)="report()">
            <svg lucideFlag aria-hidden="true"></svg> Denunciar
          </button>
          @if (canModerate()) {
            <button type="button" cdkMenuItem class="menu-item" (cdkMenuItemTriggered)="moderate()">
              <svg lucideShield aria-hidden="true"></svg> Remover da conversa
            </button>
          }
        }
      </div>
    </ng-template>
  `,
  styleUrl: './comment-item.css',
})
export class CommentItem {
  private readonly source = inject(Comments);
  private readonly communities = inject(Communities);
  private readonly confirm = inject(Confirm);
  private readonly dialogs = inject(ContentDialogs);
  private readonly toasts = inject(Toasts);
  protected readonly session = inject(Session);

  readonly comment = input.required<CommentNode>();
  readonly postId = input.required<string>();
  readonly communityId = input.required<string>();
  readonly canReply = input(true);
  readonly changed = output<void>();

  protected readonly mode = signal<'read' | 'reply' | 'edit'>('read');
  protected readonly authorName = computed(
    () => this.comment().author?.display_name ?? DELETED_PERSON,
  );
  protected readonly isGone = computed(() =>
    Boolean(this.comment().deleted_at ?? this.comment().removed_at),
  );
  protected readonly isMine = computed(() => this.session.isMe(this.comment().author_id));
  protected readonly canModerate = computed(() => this.communities.canModerate(this.communityId()));

  protected finish(): void {
    this.mode.set('read');
    this.changed.emit();
  }

  protected async remove(): Promise<void> {
    const agreed = await this.confirm.ask({
      heading: 'Apagar este comentário?',
      text: 'As respostas continuam na conversa. Não dá para desfazer.',
      action: 'Apagar comentário',
    });
    if (!agreed) {
      return;
    }
    try {
      await this.source.remove(this.comment().id);
      this.toasts.ok('Comentário apagado.');
      this.changed.emit();
    } catch (error) {
      this.toasts.error(error);
    }
  }

  protected async report(): Promise<void> {
    await this.dialogs.report({ type: 'comment', id: this.comment().id });
  }

  protected async moderate(): Promise<void> {
    if (await this.dialogs.remove({ type: 'comment', id: this.comment().id })) {
      this.changed.emit();
    }
  }
}
