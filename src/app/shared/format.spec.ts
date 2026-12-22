import { plainText, plural, slugify, timeAgo } from './format';

describe('timeAgo', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');

  it.each([
    ['2026-12-22T11:59:40Z', 'agora'],
    ['2026-12-22T11:59:00Z', 'há 1 minuto'],
    ['2026-12-22T07:00:00Z', 'há 5 horas'],
    ['2026-12-21T12:00:00Z', 'ontem'],
    ['2026-12-08T12:00:00Z', 'há 2 semanas'],
  ])('%s vira "%s"', (date, expected) => {
    expect(timeAgo(date, now)).toBe(expected);
  });
});

describe('plural', () => {
  it('concorda com a quantidade', () => {
    expect(plural(1, 'comentário')).toBe('1 comentário');
    expect(plural(0, 'comentário')).toBe('0 comentários');
    expect(plural(1200, 'mês', 'meses')).toBe('1.200 meses');
  });
});

describe('plainText', () => {
  it('tira a marcação e mantém o texto', () => {
    expect(plainText('**Oi**, veja [isto](https://a.b) e `aquilo`.')).toBe(
      'Oi, veja isto e aquilo.',
    );
  });

  it('transforma título e itens de lista em frases', () => {
    expect(plainText('## Funcionou\n1. README claro\n2. Link que abre.')).toBe(
      'Funcionou. README claro. Link que abre.',
    );
  });

  it('pula tabelas e blocos de código', () => {
    expect(plainText('Antes.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nx()\n```\nDepois.')).toBe(
      'Antes. Depois.',
    );
  });

  it('não confunde nome_com_sublinhado com itálico', () => {
    expect(plainText('use minha_var_aqui.')).toBe('use minha_var_aqui.');
  });
});

describe('slugify', () => {
  it('vira um endereço válido', () => {
    expect(slugify('Café Coado & Cia!')).toBe('cafe-coado-cia');
    expect(slugify('  ---  ')).toBe('');
    expect(slugify('a'.repeat(31) + ' bcd')).toBe('a'.repeat(31));
  });
});
