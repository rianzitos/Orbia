import { nameFromFile, nextImageName } from './image-names';
import { ITEM_LENGTH } from './tier-draft';

describe('nameFromFile', () => {
  it.each([
    ['hollow-knight.png', 'Hollow knight'],
    ['O último trem.webp', 'O último trem'],
    ['stardew_valley (1).jpeg', 'Stardew valley'],
    ['Dr. Mario.png', 'Dr. Mario'],
    ['1942.png', '1942'],
  ])('%s vira %s', (file, name) => {
    expect(nameFromFile(file)).toBe(name);
  });

  it.each([
    'image.png',
    'IMG_2034.jpg',
    'IMG-20260101-WA0001.jpg',
    'Captura de Tela 2026-01-01 às 10.20.30.png',
    'Screenshot 2026-01-01 at 10.20.30 PM.png',
    '3f2ab1c9-12ab-4c00-9f11-aabbccddeeff.webp',
  ])('%s não diz nada sobre a imagem', (file) => {
    expect(nameFromFile(file)).toBe('');
  });

  it('junta a letra e o acento que o macOS separa', () => {
    expect(nameFromFile('a\u0303o.png')).toBe('\u00c3o');
  });

  it('respeita o tamanho que o banco aceita', () => {
    expect(nameFromFile(`${'a'.repeat(80)}.png`)).toHaveLength(ITEM_LENGTH);
  });
});

describe('nextImageName', () => {
  it('usa o primeiro número livre', () => {
    expect(nextImageName(new Set(['Imagem 1', 'Imagem 3']))).toBe('Imagem 2');
  });
});
