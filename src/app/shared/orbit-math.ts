// Geometria das órbitas. Só funções puras: mesma entrada, mesma saída, sem tocar na
// tela. É o que permite testar tudo isto sem abrir um navegador.

const TAU = Math.PI * 2;

/** Texto vira número sempre igual (FNV-1a). Base para gerar desenhos a partir de um nome. */
export function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

/** Sorteio com semente (mulberry32): a mesma semente repete a mesma sequência. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Point {
  x: number;
  y: number;
}

/** Ponto num círculo. 0 grau fica à direita e o ângulo cresce no sentido horário. */
export function pointAt(cx: number, cy: number, radius: number, degrees: number): Point {
  const angle = (degrees / 360) * TAU;
  return { x: round(cx + radius * Math.cos(angle)), y: round(cy + radius * Math.sin(angle)) };
}

/** Atributo "d" de um <path> em arco, de um ângulo até outro, no sentido horário. */
export function arcPath(cx: number, cy: number, radius: number, from: number, to: number): string {
  const start = pointAt(cx, cy, radius, from);
  const end = pointAt(cx, cy, radius, to);
  const largeArc = to - from > 180 ? 1 : 0;
  return `M${start.x} ${start.y}A${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

// O símbolo de cada comunidade ----------------------------------------------------------

export interface Glyph {
  arcs: string[];
  dot: Point;
}

/**
 * Desenha o símbolo de uma comunidade a partir do endereço dela: anéis abertos e um
 * ponto, a mesma gramática da marca ORBIA. O mesmo endereço gera sempre o mesmo
 * desenho, então nada precisa ser salvo no banco.
 *
 * Coordenadas para viewBox="0 0 40 40".
 */
export function communityGlyph(slug: string): Glyph {
  const next = seeded(hash(slug));
  const between = (min: number, max: number) => min + next() * (max - min);

  const outerStart = between(0, 360);
  const outerSweep = between(190, 310);
  const arcs = [arcPath(20, 20, 16, outerStart, outerStart + outerSweep)];

  const middleStart = outerStart + between(60, 300);
  arcs.push(arcPath(20, 20, 10, middleStart, middleStart + between(80, 270)));

  if (next() > 0.45) {
    const innerStart = middleStart + between(60, 300);
    arcs.push(arcPath(20, 20, 4.5, innerStart, innerStart + between(120, 260)));
  }

  return { arcs, dot: pointAt(20, 20, 16, outerStart + outerSweep) };
}

// O banner de cada comunidade -------------------------------------------------------------

/** O quadro do banner. O SVG corta as sobras, então ele serve para qualquer proporção. */
export const SCENE = { width: 800, height: 200 };

/** As órbitas em volta do símbolo, da mais longe para a mais perto. */
export const SCENE_ORBITS = [640, 520, 410, 310, 220] as const;

/** Acima disso o banner fica cheio, e quem entra não ganha um ponto novo. */
const MAX_SEATS = 24;
const SEAT_MARGIN = 16;
const SEAT_DISTANCE = { first: 64, last: 22 };

export interface CommunityScene {
  /** Onde fica o símbolo. Sempre num dos lados, para as órbitas atravessarem o resto. */
  center: Point;
  /** O lugar de quem está vendo a página. */
  mySeat: Point;
  /** Os lugares das outras pessoas, na ordem em que são ocupados. */
  seats: Point[];
}

/**
 * A comunidade vista de perto: o símbolo dela no centro e as pessoas em volta. Como no símbolo,
 * o endereço decide tudo. Os lugares saem sempre na mesma ordem, então quando alguém entra
 * aparece um ponto a mais e nenhum dos outros sai do lugar.
 */
export function communityScene(slug: string): CommunityScene {
  const next = seeded(hash(`banner/${slug}`));
  const between = (min: number, max: number) => min + next() * (max - min);

  const isOnLeft = next() < 0.5;
  const center = {
    x: round(isOnLeft ? between(105, 150) : between(650, 695)),
    y: round(between(75, 125)),
  };
  // Escolhe a altura, e não o ângulo: quase todo ângulo cairia fora do quadro.
  const seatAt = (radius: number, y: number): Point => {
    const reach = Math.sqrt(radius ** 2 - (y - center.y) ** 2);
    return { x: round(center.x + (isOnLeft ? reach : -reach)), y: round(y) };
  };

  // A órbita do meio e o alto do quadro: o único canto que nenhum tamanho de tela corta.
  const mySeat = seatAt(SCENE_ORBITS[2], between(45, 105));

  const seats: Point[] = [];
  for (let draw = 0; draw < 400 && seats.length < MAX_SEATS; draw++) {
    const radius = SCENE_ORBITS[Math.floor(next() * SCENE_ORBITS.length)];
    const seat = seatAt(radius, between(SEAT_MARGIN, SCENE.height - SEAT_MARGIN));
    const isInside = seat.x > SEAT_MARGIN && seat.x < SCENE.width - SEAT_MARGIN;
    // Os primeiros ficam longe uns dos outros, e o espaço diminui conforme enche. Três pontos
    // juntos, um em cima do outro, pareceriam um botão de menu.
    const distance = Math.max(SEAT_DISTANCE.first - 3 * seats.length, SEAT_DISTANCE.last);
    const isFree = [mySeat, ...seats].every(
      (taken) => Math.hypot(taken.x - seat.x, taken.y - seat.y) >= distance,
    );
    if (isInside && isFree) {
      seats.push(seat);
    }
  }
  return { center, mySeat, seats };
}

// Tier list em órbita ------------------------------------------------------------------------

export interface OrbitInput<Item> {
  /** Itens de cada categoria, da melhor (centro) para a pior (borda). */
  rings: readonly (readonly Item[])[];
  width: number;
  /** Altura mínima. Cresce se alguma categoria precisar de mais espaço. */
  minHeight: number;
  /** Distância vertical entre dois nomes vizinhos. */
  rowHeight: number;
  /** Acima disso, o último lugar do anel vira "+N". */
  maxPerRing: number;
}

export interface OrbitNode<Item> {
  item: Item | null;
  /** Quantos itens ficaram de fora. Só existe no nó "+N", em que item é nulo. */
  hidden: number;
  x: number;
  y: number;
  /** Espaço livre até o próximo anel, para o nome não atravessar a linha. */
  room: number;
}

export interface OrbitRing<Item> {
  radius: number;
  nodes: OrbitNode<Item>[];
}

export interface OrbitLayout<Item> {
  height: number;
  rings: OrbitRing<Item>[];
}

/** Metade da abertura de cada anel, onde fica o nome da categoria. */
export const RING_GAP = 18;

const EDGE = 18;

/**
 * Distribui os itens em meias-órbitas com centro na borda esquerda.
 *
 * O eixo horizontal fica livre: é a abertura do anel, onde vai o nome da categoria.
 * Os itens se dividem acima e abaixo dele, espaçados por igual NA VERTICAL (e não por
 * ângulo), porque é a altura que decide se dois nomes vão se sobrepor.
 */
export function layoutOrbit<Item>(input: OrbitInput<Item>): OrbitLayout<Item> {
  const { width, minHeight, rowHeight, maxPerRing } = input;
  const slots = input.rings.map((items) => fitRing(items, maxPerRing));
  const count = Math.max(slots.length, 1);

  // Altura que cada anel pede acima (ou abaixo) do eixo.
  const reach = slots.map((ring) => RING_GAP + Math.ceil(ring.length / 2) * rowHeight);
  const half = Math.max(minHeight / 2, ...reach.map((value) => value + EDGE));

  // O primeiro anel é o menor, então é ele que limita: cresce se tiver muitos itens.
  const evenGap = width / (count + 0.62);
  const first = Math.min(Math.max(evenGap * 0.62, (reach[0] ?? 0) / 0.96), width * 0.5);
  const gap = (width - first) / count;

  const radii = slots.map((_, index) => first + index * gap);

  const rings = slots.map((ring, index) => {
    const radius = radii[index];
    const next = radii[index + 1] ?? width;
    const limit = Math.min(radius * 0.96, half - EDGE);
    const above = Math.ceil(ring.length / 2);

    const nodes = ring.map((slot, position) => {
      const isAbove = position < above;
      const inSide = isAbove ? above : ring.length - above;
      const rank = isAbove ? above - position : position - above + 1;
      const step = (limit - RING_GAP) / inSide;
      const distance = RING_GAP + step * (rank - 0.35);
      const y = isAbove ? -distance : distance;
      const x = Math.sqrt(Math.max(radius ** 2 - y ** 2, 0));
      const nextX = Math.sqrt(Math.max(next ** 2 - y ** 2, 0));
      return { ...slot, x: round(x), y: round(half + y), room: round(Math.max(nextX - x, 0)) };
    });

    return { radius: round(radius), nodes };
  });

  return { height: round(half * 2), rings };
}

function fitRing<Item>(
  items: readonly Item[],
  max: number,
): { item: Item | null; hidden: number }[] {
  if (items.length <= max) {
    return items.map((item) => ({ item, hidden: 0 }));
  }
  const shown = items.slice(0, max - 1).map((item) => ({ item, hidden: 0 }));
  return [...shown, { item: null, hidden: items.length - shown.length }];
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
