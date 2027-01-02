import { DOCUMENT, inject } from '@angular/core';
import { type NavigationError, Router } from '@angular/router';

/**
 * Cada página tem o próprio arquivo, e ele muda de nome quando o site é atualizado. Para quem
 * estava com o site aberto, o arquivo antigo não existe mais, e clicar num link não faria nada.
 * Abrir o endereço do jeito comum traz a versão nova.
 */
export function openFromServer({ url }: NavigationError): void {
  // Se já falhou ao abrir o site, abrir de novo daria no mesmo, sem parar.
  if (inject(Router).lastSuccessfulNavigation()) {
    inject(DOCUMENT).location.assign(url);
  }
}
