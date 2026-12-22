import { sanitizeUserHtml } from './markdown-text';

describe('sanitizeUserHtml', () => {
  it('mantém a formatação comum', () => {
    expect(sanitizeUserHtml('<p><strong>oi</strong></p>')).toBe('<p><strong>oi</strong></p>');
  });

  it.each([
    ['<script>alert(1)</script>', 'script'],
    ['<img src=x onerror=alert(1)>', 'onerror'],
    ['<p onclick="alert(1)">oi</p>', 'onclick'],
    ['<a href="javascript:alert(1)">oi</a>', 'javascript'],
    ['<iframe src="https://a.b"></iframe>', 'iframe'],
    ['<p style="position:fixed">oi</p>', 'style'],
  ])('limpa %s', (html, forbidden) => {
    expect(sanitizeUserHtml(html)).not.toContain(forbidden);
  });

  it('abre links em outra aba, sem dar acesso à nossa página', () => {
    const html = sanitizeUserHtml('<a href="https://exemplo.dev">link</a>');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('noopener');
    expect(html).toContain('nofollow');
  });
});
