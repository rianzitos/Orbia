import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * O que vale para o site inteiro e não cabe no cabeçalho. Sem isto, quem só está visitando
 * não teria como chegar às regras nem ao código.
 */
@Component({
  selector: 'app-site-footer',
  imports: [RouterLink],
  template: `
    <nav aria-label="Sobre a ORBIA">
      <a class="link" routerLink="/regras">Regras</a>
      <a class="link" routerLink="/privacidade">O que guardamos sobre você</a>
      <a class="link" href="https://github.com/rianzitos/Orbia">Código no GitHub</a>
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1.5rem;
      font-size: var(--text-sm);
    }
    a {
      padding-block: 0.375rem;
    }
  `,
})
export class SiteFooter {}
