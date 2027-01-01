import { inParallel } from './in-parallel';

const pause = () => new Promise((resolve) => setTimeout(resolve, 1));

describe('inParallel', () => {
  it('faz tudo, sem passar do limite ao mesmo tempo', async () => {
    const done: number[] = [];
    let running = 0;
    let most = 0;
    await inParallel([1, 2, 3, 4, 5], 2, async (n) => {
      most = Math.max(most, ++running);
      await pause();
      running--;
      done.push(n);
    });
    expect(done).toHaveLength(5);
    expect(most).toBe(2);
  });

  it('para a fila na primeira falha e espera quem já tinha começado', async () => {
    const finished: number[] = [];
    const work = inParallel([1, 2, 3, 4], 2, async (n) => {
      if (n === 1) {
        throw new Error('caiu');
      }
      await pause();
      finished.push(n);
    });
    await expect(work).rejects.toThrow('caiu');
    expect(finished).toEqual([2]);
  });
});
