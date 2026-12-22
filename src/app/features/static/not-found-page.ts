import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthFrame } from '../auth/auth-frame';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink, AuthFrame],
  template: `
    <app-auth-frame heading="Fora de órbita">
      <p>Não existe nada neste endereço. Ele pode ter mudado ou ter sido digitado errado.</p>
      <div class="mt-6 flex flex-wrap gap-2">
        <a routerLink="/" class="btn btn-action">Ver o feed</a>
        <a routerLink="/comunidades" class="btn btn-line">Explorar comunidades</a>
      </div>
    </app-auth-frame>
  `,
})
export class NotFoundPage {}
