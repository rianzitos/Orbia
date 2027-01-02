import { SCENE, arcPath, communityGlyph, communityScene, layoutOrbit, pointAt } from './orbit-math';

describe('pointAt', () => {
  it('começa à direita e anda no sentido horário', () => {
    expect(pointAt(0, 0, 10, 0)).toEqual({ x: 10, y: 0 });
    expect(pointAt(0, 0, 10, 90)).toEqual({ x: 0, y: 10 });
  });
});

describe('arcPath', () => {
  it('avisa o SVG quando o arco passa de meia volta', () => {
    expect(arcPath(0, 0, 10, 0, 90)).toContain('0 0 1');
    expect(arcPath(0, 0, 10, 0, 270)).toContain('0 1 1');
  });
});

describe('communityGlyph', () => {
  it('desenha sempre igual para o mesmo endereço', () => {
    expect(communityGlyph('cafe-coado')).toEqual(communityGlyph('cafe-coado'));
  });

  it('desenha diferente para endereços diferentes', () => {
    const drawings = ['cafe-coado', 'padaria', 'teclados', 'trilhas', 'varzea'].map((slug) =>
      JSON.stringify(communityGlyph(slug)),
    );
    expect(new Set(drawings).size).toBe(drawings.length);
  });
});

describe('communityScene', () => {
  const scenes = Array.from({ length: 300 }, (_, n) => communityScene(`comunidade-${n}`));

  it('desenha sempre igual para o mesmo endereço', () => {
    expect(communityScene('padaria')).toEqual(communityScene('padaria'));
  });

  it('põe todo mundo dentro do quadro, e ninguém em cima de ninguém', () => {
    for (const { mySeat, seats } of scenes) {
      const everyone = [mySeat, ...seats];
      for (const [index, { x, y }] of everyone.entries()) {
        expect(x).toBeGreaterThan(10);
        expect(x).toBeLessThan(SCENE.width - 10);
        expect(y).toBeGreaterThan(10);
        expect(y).toBeLessThan(SCENE.height - 10);
        for (const other of everyone.slice(index + 1)) {
          expect(Math.hypot(other.x - x, other.y - y)).toBeGreaterThan(20);
        }
      }
    }
  });

  it('espalha as primeiras pessoas e ainda tem lugar para muitas', () => {
    for (const { mySeat, seats } of scenes) {
      const first = [mySeat, ...seats.slice(0, 7)];
      for (const [index, { x, y }] of first.entries()) {
        for (const other of first.slice(index + 1)) {
          expect(Math.hypot(other.x - x, other.y - y)).toBeGreaterThan(40);
        }
      }
      expect(seats.length).toBeGreaterThanOrEqual(20);
    }
  });

  // O celular corta os lados do banner e escreve no meio dele.
  it('deixa o seu ponto à vista até num celular de 320 pixels', () => {
    for (const { mySeat } of scenes) {
      const fromMiddle = Math.abs(mySeat.x - SCENE.width / 2);
      expect(fromMiddle).toBeGreaterThan(105);
      expect(fromMiddle).toBeLessThan(190);
    }
  });
});

describe('layoutOrbit', () => {
  const base = { width: 720, minHeight: 340, rowHeight: 27, maxPerRing: 9 };
  const items = (count: number) => Array.from({ length: count }, (_, i) => `item ${i}`);

  it('põe a melhor categoria no anel mais perto do centro', () => {
    const { rings } = layoutOrbit({ ...base, rings: [['a'], ['b'], ['c']] });
    expect(rings[0].radius).toBeLessThan(rings[1].radius);
    expect(rings[1].radius).toBeLessThan(rings[2].radius);
  });

  it('coloca cada item em cima da linha do anel dele', () => {
    const { rings, height } = layoutOrbit({ ...base, rings: [items(5), items(6)] });
    for (const ring of rings) {
      for (const node of ring.nodes) {
        expect(Math.hypot(node.x, node.y - height / 2)).toBeCloseTo(ring.radius, 0);
      }
    }
  });

  it('nunca deixa dois nomes do mesmo anel mais próximos que uma linha', () => {
    const { rings } = layoutOrbit({ ...base, rings: [items(9), items(9), items(2)] });
    for (const ring of rings) {
      const heights = ring.nodes.map((node) => node.y).sort((a, b) => a - b);
      for (let i = 1; i < heights.length; i++) {
        expect(heights[i] - heights[i - 1]).toBeGreaterThanOrEqual(base.rowHeight - 1);
      }
    }
  });

  it('mantém tudo dentro da figura', () => {
    const { rings, height } = layoutOrbit({ ...base, rings: [items(9), items(9)] });
    for (const node of rings.flatMap((ring) => ring.nodes)) {
      expect(node.y).toBeGreaterThan(0);
      expect(node.y).toBeLessThan(height);
      expect(node.x).toBeLessThan(base.width);
    }
  });

  it('resume o que não cabe em "+N"', () => {
    const { rings } = layoutOrbit({ ...base, rings: [items(20)] });
    expect(rings[0].nodes).toHaveLength(9);
    expect(rings[0].nodes.at(-1)).toMatchObject({ item: null, hidden: 12 });
  });

  it('aceita categoria vazia', () => {
    expect(layoutOrbit({ ...base, rings: [[], ['a']] }).rings[0].nodes).toEqual([]);
  });
});
