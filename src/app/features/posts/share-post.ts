import { Service, inject } from '@angular/core';
import { AppError } from '../../core/errors';
import type { FeedPost } from '../../core/models';
import { Toasts } from '../../shared/toasts';

type Shareable = Pick<FeedPost, 'id' | 'title'>;

/** Manda o link de uma publicação para fora da ORBIA. */
@Service()
export class SharePost {
  private readonly toasts = inject(Toasts);

  async share(post: Shareable): Promise<void> {
    // Só no toque: no celular abre a lista de aplicativos. No computador, o que a pessoa
    // quer é o link copiado, e a janela do sistema fica no caminho.
    if ('share' in navigator && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: post.title, url: linkTo(post) });
        return;
      } catch (error) {
        // Desistir de compartilhar não é falha. Qualquer outro motivo cai na cópia.
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
      }
    }
    await this.copyLink(post);
  }

  async copyLink(post: Shareable): Promise<void> {
    try {
      await navigator.clipboard.writeText(linkTo(post));
      this.toasts.ok('Link copiado.');
    } catch (cause) {
      this.toasts.error(
        new AppError('O navegador não deixou copiar. Use o endereço da página.', 'unknown', {
          cause,
        }),
      );
    }
  }
}

function linkTo(post: Shareable): string {
  return `${location.origin}/p/${post.id}`;
}
