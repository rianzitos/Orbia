import { Component, input } from '@angular/core';
import DOMPurify from 'dompurify';
import { MarkdownComponent, SANITIZE, provideMarkdown } from 'ngx-markdown';

// O texto vem de qualquer pessoa. O Markdown aceita HTML no meio, então o resultado
// passa por uma lista do que PODE existir; o resto (script, iframe, onclick, style)
// some. Lista do que pode é mais segura que lista do que não pode: ninguém precisa
// lembrar de bloquear o truque novo.
const ALLOWED = {
  ALLOWED_TAGS: [
    'p',
    'br',
    'hr',
    'strong',
    'em',
    'del',
    'code',
    'pre',
    'blockquote',
    'h1',
    'h2',
    'h3',
    'h4',
    'ul',
    'ol',
    'li',
    'a',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
  ],
  ALLOWED_ATTR: ['href', 'title', 'start'],
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|\/|#)/i,
};

export function sanitizeUserHtml(html: string): string {
  const clean = DOMPurify.sanitize(html, { ...ALLOWED, RETURN_DOM_FRAGMENT: true });
  if (!clean) {
    return '';
  }
  // Link de usuário abre em outra aba, sem dar à página de destino acesso à nossa, e
  // avisa aos buscadores que não é recomendação do site.
  for (const link of clean.querySelectorAll('a')) {
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer nofollow ugc');
  }
  const holder = document.createElement('div');
  holder.append(clean);
  return holder.innerHTML;
}

/** Mostra Markdown escrito por usuários, já limpo. */
@Component({
  selector: 'app-markdown-text',
  imports: [MarkdownComponent],
  providers: [provideMarkdown({ sanitize: { provide: SANITIZE, useValue: sanitizeUserHtml } })],
  template: `<markdown class="prose block" [data]="text()" />`,
})
export class MarkdownText {
  readonly text = input.required<string>();
}
