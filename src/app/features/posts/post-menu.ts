import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, computed, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LucideEllipsis,
  LucideFlag,
  LucideLink,
  LucidePencil,
  LucideShield,
  LucideTrash2,
} from '@lucide/angular';
import { Images } from '../../core/images';
import type { FeedPost } from '../../core/models';
import { Session } from '../../core/session';
import { Confirm } from '../../shared/confirm';
import { Toasts } from '../../shared/toasts';
import { Communities } from '../communities/communities';
import { ContentDialogs } from '../moderation/content-dialogs';
import { Posts } from './posts';

/** Ações de uma publicação. As opções mudam conforme quem olha. */
@Component({
  selector: 'app-post-menu',
  imports: [
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    RouterLink,
    LucideEllipsis,
    LucideFlag,
    LucideLink,
    LucidePencil,
    LucideShield,
    LucideTrash2,
  ],
  template: `
    <button
      type="button"
      class="btn btn-bare btn-round"
      [cdkMenuTriggerFor]="menu"
      aria-label="Mais ações"
    >
      <svg lucideEllipsis aria-hidden="true"></svg>
    </button>

    <ng-template #menu>
      <div class="menu" cdkMenu>
        <button type="button" cdkMenuItem class="menu-item" (cdkMenuItemTriggered)="copyLink()">
          <svg lucideLink aria-hidden="true"></svg> Copiar link
        </button>
        @if (isMine()) {
          @if (!post().removed_at) {
            <a cdkMenuItem class="menu-item" [routerLink]="['/p', post().id, 'editar']">
              <svg lucidePencil aria-hidden="true"></svg> Editar
            </a>
          }
          <button type="button" cdkMenuItem class="menu-item" (cdkMenuItemTriggered)="remove()">
            <svg lucideTrash2 aria-hidden="true"></svg> Excluir
          </button>
        } @else {
          <button type="button" cdkMenuItem class="menu-item" (cdkMenuItemTriggered)="report()">
            <svg lucideFlag aria-hidden="true"></svg> Denunciar
          </button>
          @if (canModerate() && !post().removed_at) {
            <button type="button" cdkMenuItem class="menu-item" (cdkMenuItemTriggered)="moderate()">
              <svg lucideShield aria-hidden="true"></svg> Remover da comunidade
            </button>
          }
        }
      </div>
    </ng-template>
  `,
})
export class PostMenu {
  private readonly session = inject(Session);
  private readonly communities = inject(Communities);
  private readonly posts = inject(Posts);
  private readonly images = inject(Images);
  private readonly router = inject(Router);
  private readonly confirm = inject(Confirm);
  private readonly dialogs = inject(ContentDialogs);
  private readonly toasts = inject(Toasts);

  readonly post = input.required<FeedPost>();
  readonly removed = output<void>();

  protected readonly isMine = computed(() => this.post().author_id === this.session.userId());
  protected readonly canModerate = computed(() =>
    this.communities.canModerate(this.post().community_id),
  );

  protected async copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(`${location.origin}/p/${this.post().id}`);
      this.toasts.ok('Link copiado.');
    } catch {
      this.toasts.error(new Error('clipboard'));
    }
  }

  protected async remove(): Promise<void> {
    const agreed = await this.confirm.ask({
      heading: 'Excluir esta publicação?',
      text: 'Os comentários e votos vão junto. Não dá para desfazer.',
      action: 'Excluir publicação',
    });
    if (!agreed) {
      return;
    }
    const post = this.post();
    try {
      await this.posts.remove(post.id);
      const pictures = [
        post.image_path,
        ...(post.tiers ?? []).flatMap((t) => t.items.map((i) => i.image_path)),
      ];
      void this.images.discard(
        'post-images',
        pictures.filter((path) => path !== null),
      );
      this.toasts.ok('Publicação excluída.');
      this.removed.emit();
    } catch (error) {
      this.toasts.error(error);
    }
  }

  protected async report(): Promise<void> {
    if (!this.session.isSignedIn()) {
      await this.router.navigate(['/entrar'], { queryParams: { voltar: this.router.url } });
      return;
    }
    await this.dialogs.report({ type: 'post', id: this.post().id });
  }

  protected async moderate(): Promise<void> {
    if (await this.dialogs.remove({ type: 'post', id: this.post().id })) {
      this.removed.emit();
    }
  }
}
