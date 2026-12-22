import { nearestTurn } from './dial';

describe('nearestTurn', () => {
  it('vai do último para o primeiro sem dar a volta inteira', () => {
    expect(nearestTurn(9, 0, 10)).toBe(10);
  });

  it('e do primeiro para o último também', () => {
    expect(nearestTurn(0, 9, 10)).toBe(-1);
  });

  it('continua de onde parou depois de várias voltas', () => {
    expect(nearestTurn(23, 4, 10)).toBe(24);
  });
});
