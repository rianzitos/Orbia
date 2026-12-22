import { inject } from '@angular/core';
import { type CanActivateFn, type CanDeactivateFn, Router } from '@angular/router';
import { Confirm } from '../shared/confirm';
import { Session } from './session';

// Guards melhoram a navegação, não protegem dados: qualquer pessoa pode alterar o
// JavaScript no próprio navegador. A proteção de verdade são as políticas do banco.

/** Páginas que exigem conta. Guarda o destino para voltar a ele depois do login. */
export const requireAccount: CanActivateFn = async (_route, state) => {
  const session = inject(Session);
  const router = inject(Router);
  await session.ready;
  return (
    session.isSignedIn() ||
    router.createUrlTree(['/entrar'], { queryParams: { voltar: state.url } })
  );
};

/** Entrar e criar conta não fazem sentido para quem já entrou. */
export const guestOnly: CanActivateFn = async () => {
  const session = inject(Session);
  const router = inject(Router);
  await session.ready;
  return !session.isSignedIn() || router.createUrlTree(['/']);
};

/** Página com algo escrito que se perderia ao sair. */
export interface HasDraft {
  hasUnsavedWork(): boolean;
}

export const keepDraft: CanDeactivateFn<HasDraft> = (page) =>
  !page.hasUnsavedWork() ||
  inject(Confirm).ask({
    heading: 'Sair sem salvar?',
    text: 'O que você escreveu nesta página vai se perder.',
    action: 'Sair sem salvar',
  });

/**
 * O destino depois do login vem da URL, e qualquer um pode montar uma URL. Só aceita
 * caminhos do próprio site: "//golpe.com" também começa com barra, mas leva para fora.
 */
export function safeReturnPath(path: string | undefined): string {
  return path && /^\/(?![/\\])/.test(path) ? path : '/';
}
