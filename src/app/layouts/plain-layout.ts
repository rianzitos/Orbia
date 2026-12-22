import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Páginas de tarefa única (publicar, conta, moderação), sem o disco. */
@Component({
  selector: 'app-plain-layout',
  imports: [RouterOutlet],
  template: `
    <main id="conteudo" tabindex="-1" class="outline-none">
      <router-outlet />
    </main>
  `,
})
export class PlainLayout {}
