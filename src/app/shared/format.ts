const relative = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short' });
const monthYear = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

const UNITS: [Intl.RelativeTimeFormatUnit, seconds: number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['week', 604_800],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

/** "há 5 horas", "ontem", "agora". */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return relative.format(Math.trunc(seconds / size), unit);
    }
  }
  return 'agora';
}

export function longDate(iso: string): string {
  return fullDate.format(new Date(iso));
}

export function monthOf(iso: string): string {
  return monthYear.format(new Date(iso));
}

/** plural(1, 'comentário') → "1 comentário"; plural(3, 'mês', 'meses') → "3 meses". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? one : many}`;
}

/** Tira a marcação do Markdown para mostrar um trecho no feed. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/(^|\W)[*_](\S[^*_]*)[*_](?=\W|$)/g, '$1$2')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('|')) // tabela não faz sentido em uma linha
    .map((line) => (/[.,:;!?…]$/.test(line) ? line : `${line}.`)) // título e item viram frase
    .join(' ')
    .replace(/\s+/g, ' ');
}

/** "Café Coado!" vira "cafe-coado". */
export function slugify(text: string, length = 32): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, length)
    .replace(/-+$/, '');
}
