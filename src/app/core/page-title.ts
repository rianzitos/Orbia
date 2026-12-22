import { Service, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';

/** "Entrar | ORBIA". Páginas com título dinâmico chamam set() quando o conteúdo chega. */
@Service()
export class PageTitle extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.set(this.buildTitle(snapshot));
  }

  set(name: string | undefined): void {
    this.title.setTitle(name ? `${name} | ORBIA` : 'ORBIA');
  }
}
