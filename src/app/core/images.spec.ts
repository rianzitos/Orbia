import { cropTo, fitWithin, imageProblem, smallPath } from './images';

describe('imageProblem', () => {
  it('aceita os formatos combinados', () => {
    expect(imageProblem({ type: 'image/webp', size: 1000 })).toBeNull();
  });

  it('recusa outros formatos e arquivos grandes demais', () => {
    expect(imageProblem({ type: 'image/svg+xml', size: 1000 })).toContain('JPEG');
    expect(imageProblem({ type: 'image/png', size: 16 * 1024 * 1024 })).toContain('15 MB');
  });
});

describe('fitWithin', () => {
  it('reduz mantendo a proporção', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it('não amplia imagem pequena', () => {
    expect(fitWithin(300, 200, 1600)).toEqual({ width: 300, height: 200 });
  });
});

describe('cropTo', () => {
  it('tira as sobras de cima e de baixo de uma imagem alta', () => {
    expect(cropTo(1200, 900, 3)).toEqual({ x: 0, y: 250, w: 1200, h: 400 });
  });

  it('tira as sobras dos lados de uma imagem larga', () => {
    expect(cropTo(1200, 900, 1)).toEqual({ x: 150, y: 0, w: 900, h: 900 });
  });

  it('não mexe no que já tem a proporção certa', () => {
    expect(cropTo(900, 300, 3)).toEqual({ x: 0, y: 0, w: 900, h: 300 });
  });
});

it('smallPath aponta para a versão menor', () => {
  expect(smallPath('dono/foto.webp')).toBe('dono/foto-sm.webp');
});
