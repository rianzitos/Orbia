import { COMMUNITY_COLORS, communityColor } from './community-colors';

// As contas da WCAG: o brilho de cada cor e a razão entre os dois.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

describe('COMMUNITY_COLORS', () => {
  it.each(Object.values(COMMUNITY_COLORS))(
    '$name dá para ler em todo lugar em que aparece',
    ({ deep, mid, light }) => {
      expect(contrast('#ffffff', deep), 'texto em cima do disco').toBeGreaterThanOrEqual(4.5);
      expect(contrast(deep, '#f9fafb'), 'símbolo no tema claro').toBeGreaterThanOrEqual(4.5);
      expect(contrast(light, '#0b0f19'), 'símbolo no tema escuro').toBeGreaterThanOrEqual(4.5);
      expect(contrast('#ffffff', mid), 'texto grande no banner').toBeGreaterThanOrEqual(3);
    },
  );
});

describe('communityColor', () => {
  it('respeita a cor que a moderação escolheu', () => {
    expect(communityColor('padaria', 'blue')).toBe('blue');
  });

  it('sem escolha, tira do endereço: sempre a mesma, e variada entre comunidades', () => {
    expect(communityColor('padaria', null)).toBe(communityColor('padaria', null));
    const slugs = ['padaria', 'teclados', 'trilhas', 'varzea', 'plantas', 'cafe-coado'];
    const colors = slugs.map((slug) => communityColor(slug, null));
    expect(new Set(colors).size).toBeGreaterThan(2);
  });
});
