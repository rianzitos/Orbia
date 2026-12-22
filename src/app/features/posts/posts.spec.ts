import { applyVote } from './posts';

describe('applyVote', () => {
  it('soma um voto novo', () => {
    expect(applyVote({ up: 2, down: 1, mine: 0 }, 1)).toEqual({ up: 3, down: 1, mine: 1 });
  });

  it('troca de lado mexendo nos dois totais', () => {
    expect(applyVote({ up: 3, down: 1, mine: 1 }, -1)).toEqual({ up: 2, down: 2, mine: -1 });
  });

  it('retira o voto', () => {
    expect(applyVote({ up: 3, down: 1, mine: 1 }, 0)).toEqual({ up: 2, down: 1, mine: 0 });
  });

  it('votar igual de novo não muda nada', () => {
    expect(applyVote({ up: 3, down: 1, mine: 1 }, 1)).toEqual({ up: 3, down: 1, mine: 1 });
  });
});
