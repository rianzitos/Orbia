import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** O nome no lugar de quem excluiu a conta. O banco usa o mesmo nas consultas prontas. */
export const DELETED_PERSON = 'Usuário excluído';

/** O nome de quem escreveu. Leva ao perfil, se ainda houver um. */
@Component({
  selector: 'app-author-name',
  imports: [RouterLink],
  template: `
    @if (username(); as handle) {
      <a class="hover:underline" [routerLink]="['/u', handle]">{{ name() }}</a>
    } @else {
      <span>{{ name() }}</span>
    }
  `,
})
export class AuthorName {
  readonly username = input.required<string | null | undefined>();
  readonly name = input.required<string>();
}
