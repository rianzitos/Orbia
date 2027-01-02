import { canRemove, orbitAngles, whoIsIn } from './voice-rules';

describe('canRemove', () => {
  it('segue a mesma hierarquia do banco', () => {
    expect(canRemove('owner', 'moderator')).toBe(true);
    expect(canRemove('moderator', 'member')).toBe(true);
    expect(canRemove('moderator', 'moderator')).toBe(false);
    expect(canRemove('moderator', 'owner')).toBe(false);
    expect(canRemove('member', 'member')).toBe(false);
    expect(canRemove(null, 'member')).toBe(false);
  });
});

describe('orbitAngles', () => {
  it('deixa você embaixo, não importa quando entrou', () => {
    expect(orbitAngles(4, 0)[0]).toBe(90);
    expect(orbitAngles(4, 3)[3]).toBe(90);
  });

  it('espaça as pessoas por igual', () => {
    expect(orbitAngles(3, 0)).toEqual([90, 210, 330]);
  });

  it('funciona com a sala vazia e vista de fora', () => {
    expect(orbitAngles(0, -1)).toEqual([]);
    expect(orbitAngles(1, -1)).toEqual([-90]);
  });
});

describe('whoIsIn', () => {
  it('cita até duas pessoas e conta o resto', () => {
    expect(whoIsIn([])).toBe('Ninguém na sala agora');
    expect(whoIsIn(['Nina'])).toBe('Nina está na sala');
    expect(whoIsIn(['Nina', 'Caio'])).toBe('Nina e Caio estão na sala');
    expect(whoIsIn(['Nina', 'Caio', 'Bia', 'Davi'])).toBe('Nina, Caio e mais 2 estão na sala');
  });
});
