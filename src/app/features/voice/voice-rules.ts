import type { CommunityRole } from '../../core/models';

// Contas e textos da sala que não dependem da tela, para dar para testar sozinhos.

/** A mesma regra de moderate_voice() no banco. Aqui ela só decide o que aparece no menu. */
export function canRemove(mine: CommunityRole | null, theirs: CommunityRole): boolean {
  return mine === 'owner' ? theirs !== 'owner' : mine === 'moderator' && theirs === 'member';
}

/**
 * O ângulo de cada pessoa no anel, espaçadas por igual. Quem está olhando fica embaixo (90°);
 * de fora da sala (meIndex -1), a primeira pessoa fica em cima.
 */
export function orbitAngles(count: number, meIndex: number): number[] {
  const step = 360 / Math.max(count, 1);
  const first = meIndex === -1 ? -90 : 90 - meIndex * step;
  return Array.from({ length: count }, (_, index) => first + index * step);
}

/** "Bruna, Davi e mais 2 estão na sala". */
export function whoIsIn(names: readonly string[]): string {
  const [first, second] = names;
  switch (names.length) {
    case 0:
      return 'Ninguém na sala agora';
    case 1:
      return `${first} está na sala`;
    case 2:
      return `${first} e ${second} estão na sala`;
    default:
      return `${first}, ${second} e mais ${names.length - 2} estão na sala`;
  }
}
