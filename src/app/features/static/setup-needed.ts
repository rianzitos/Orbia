import { Component } from '@angular/core';

/** Aparece no lugar do site enquanto o arquivo .env não foi preenchido. */
@Component({
  selector: 'app-root',
  template: `
    <main class="page-column prose">
      <h1 class="!text-2xl !font-extrabold">Falta ligar o Supabase</h1>
      <p>O site abriu, mas ainda não sabe com qual banco conversar.</p>
      <ol>
        <li>Copie o arquivo <code>.env.example</code> e chame a cópia de <code>.env</code>.</li>
        <li>
          Preencha <code>SUPABASE_URL</code> e <code>SUPABASE_PUBLISHABLE_KEY</code>. No painel do
          Supabase, os dois estão no botão <strong>Connect</strong> do seu projeto.
        </li>
        <li>Pare o servidor com Ctrl+C e rode <code>npm start</code> de novo.</li>
      </ol>
      <p>O passo a passo completo está em <code>docs/INSTALACAO.md</code>.</p>
    </main>
  `,
})
export class SetupNeeded {}
