import { CONSEQUENCES, RULES, RULES_VERSION } from './rules';

describe('regras', () => {
  const stops = [...RULES, CONSEQUENCES];

  it('cada uma tem um endereço próprio, que serve na URL', () => {
    const ids = stops.map((stop) => stop.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(id).toMatch(/^[a-z]+$/));
  });

  // O aro reserva pouco espaço por nome: um longo demais encosta no vizinho.
  it('o nome no aro cabe em uma linha', () => {
    stops.forEach((stop) => expect(stop.label.length).toBeLessThanOrEqual(14));
  });

  it('a versão é uma data de verdade', () => {
    expect(new Date(RULES_VERSION).toISOString().slice(0, 10)).toBe(RULES_VERSION);
  });
});
