import { flow, imageFileName, wrapText } from './tier-image';

// Cada letra com 10 de largura: dá para conferir a conta de cabeça.
const measure = (text: string) => Array.from(text).length * 10;

describe('wrapText', () => {
  it('quebra entre palavras', () => {
    expect(wrapText('do melhor ao pior', 100, measure)).toEqual(['do melhor', 'ao pior']);
  });

  it('parte a palavra que não cabe em linha nenhuma', () => {
    expect(wrapText('o paralelepípedo', 60, measure)).toEqual(['o', 'parale', 'lepípe', 'do']);
  });

  it('não parte um emoji ao meio', () => {
    expect(wrapText('🍞🍞🍞', 20, measure)).toEqual(['🍞🍞', '🍞']);
  });
});

describe('flow', () => {
  const box = (width: number, height = 50) => ({ width, height });

  it('passa para a linha de baixo quando acaba a largura', () => {
    const { places, height } = flow([box(60), box(60), box(60)], 130, 10);
    expect(places).toEqual([
      { x: 0, y: 0 },
      { x: 70, y: 0 },
      { x: 0, y: 60 },
    ]);
    expect(height).toBe(110);
  });

  it('centraliza o item baixo ao lado da capa alta', () => {
    expect(flow([box(60, 100), box(60, 40)], 200, 10).places[1]).toEqual({ x: 70, y: 30 });
  });

  it('aceita categoria vazia', () => {
    expect(flow([], 200, 10)).toEqual({ places: [], height: 0 });
  });
});

describe('imageFileName', () => {
  it('tira acento e pontuação', () => {
    expect(imageFileName('Pães do bairro, do melhor ao pior!')).toBe(
      'paes-do-bairro-do-melhor-ao-pior.png',
    );
  });

  it('tem um nome reserva', () => {
    expect(imageFileName('🍞')).toBe('tier-list.png');
  });
});
