import type { Tier, TierItem } from '../../core/models';
import { TIER_COLORS } from './tier-colors';

// Desenha a tier list num <canvas>, no formato de faixas, para virar um arquivo. O canvas não
// tem layout como o CSS: cada posição é calculada aqui. Em troca, não precisa de biblioteca e
// o resultado é igual em qualquer navegador e tamanho de tela.

export interface TierImageData {
  title: string;
  byline: string;
  tiers: Tier[];
  pool: TierItem[];
  /** Endereço do site, no rodapé: quem recebe a imagem descobre de onde ela veio. */
  site: string;
}

export interface Box {
  width: number;
  height: number;
}

interface Placed {
  x: number;
  y: number;
}

/** Mede um texto com a fonte atual. Separado do canvas para dar para testar sem ele. */
export type Measure = (text: string) => number;

interface Piece extends Box {
  label: string;
  cover: ImageBitmap | null;
}

interface Row {
  label: string;
  fill: string;
  ink: string;
  size: number;
  lines: string[];
  pieces: Piece[];
  places: Placed[];
  height: number;
}

const WIDTH = 1080;
const MARGIN = 48;
const LABEL = 148;
const GAP = 8;
const INSET = 12;
const COVER = 132;
const CHIP = 56;
const TIGHT = '-1.2px';
const ITEMS = WIDTH - 2 * MARGIN - LABEL - GAP - 2 * INSET;

// O iPhone não cria um canvas com mais de 16,7 milhões de pixels.
const MAX_PIXELS = 16_000_000;

// Sempre no escuro, como a órbita: as capas aparecem mais e a imagem é a mesma para todos.
const PAGE = '#0b0f19';
const STRIP = '#111827';
const INK = '#f9fafb';
const SOFT = '#a7b0c4';
const SIGNAL = '#22d3ee';

const display = (size: number) => `800 ${size}px "Plus Jakarta Sans Variable", sans-serif`;
const text = (size: number) => `500 ${size}px "Inter Variable", sans-serif`;

/** O arquivo PNG da tier list. `urlOf` diz onde está a capa de cada item. */
export async function tierImage(
  data: TierImageData,
  urlOf: (item: TierItem) => string | null,
): Promise<Blob> {
  const everything = [data.title, data.byline, data.site, 'ORBIA', ...names(data)].join(' ');
  const [covers] = await Promise.all([
    loadCovers([...data.tiers.flatMap((tier) => tier.items), ...data.pool], urlOf),
    // Sem isto, o canvas usaria uma fonte qualquer até a certa chegar. O texto vai junto
    // porque o navegador só baixa as partes da fonte que têm aquelas letras.
    document.fonts.load(display(40), everything),
    document.fonts.load(text(24), everything),
  ]);

  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d')!;
  const measureIn =
    (font: string): Measure =>
    (value) => {
      pen.font = font;
      return pen.measureText(value).width;
    };

  pen.letterSpacing = TIGHT; // o mesmo ajuste dos títulos do site
  const title = wrapText(data.title, WIDTH - 2 * MARGIN, measureIn(display(48)));
  pen.letterSpacing = '0px';
  const rows = [
    ...data.tiers.map((tier) => ({ ...tier, ...TIER_COLORS[tier.color_key] })),
    ...(data.pool.length > 0 ? [{ label: 'Fora', items: data.pool, fill: STRIP, ink: INK }] : []),
  ].map((tier) => layoutRow(tier, covers, measureIn));

  const titleEnd = MARGIN + title.length * 56;
  const top = titleEnd + 62;
  const bottom = top + rows.reduce((sum, row) => sum + row.height + GAP, 0);
  const height = Math.ceil(bottom + 92);

  const scale = Math.min(2, Math.sqrt(MAX_PIXELS / (WIDTH * height)));
  canvas.width = Math.floor(WIDTH * scale);
  canvas.height = Math.floor(height * scale);
  pen.scale(scale, scale);
  pen.imageSmoothingQuality = 'high';
  pen.textBaseline = 'middle';

  pen.fillStyle = PAGE;
  pen.fillRect(0, 0, WIDTH, height);

  pen.fillStyle = INK;
  pen.font = display(48);
  pen.letterSpacing = TIGHT;
  title.forEach((line, index) => pen.fillText(line, MARGIN, MARGIN + 26 + index * 56));
  pen.letterSpacing = '0px';
  pen.fillStyle = SOFT;
  pen.font = text(24);
  pen.fillText(data.byline, MARGIN, titleEnd + 20, WIDTH - 2 * MARGIN);

  let y = top;
  for (const row of rows) {
    drawRow(pen, row, y);
    y += row.height + GAP;
  }
  drawFooter(pen, data.site, height - 46);

  covers.forEach((cover) => cover.close());
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('O canvas não gerou a imagem.'))),
      'image/png',
    );
  });
}

/** Quebra o texto em linhas que cabem em `width`. Palavra maior que a linha é partida. */
export function wrapText(value: string, width: number, measure: Measure): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of value.trim().split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (measure(longer) <= width) {
      line = longer;
      continue;
    }
    if (line) {
      lines.push(line);
    }
    line = '';
    // Array.from separa por letra sem partir um emoji ao meio.
    for (const letter of Array.from(word)) {
      if (line && measure(line + letter) > width) {
        lines.push(line);
        line = '';
      }
      line += letter;
    }
  }
  return [...lines, line];
}

/** Põe as caixas em linhas, como `flex-wrap`, com cada uma no meio da altura da linha. */
export function flow(boxes: Box[], width: number, gap: number) {
  const places: Placed[] = [];
  let y = 0;
  let start = 0;
  while (start < boxes.length) {
    let end = start;
    let used = 0;
    while (end < boxes.length && (end === start || used + boxes[end].width <= width)) {
      used += boxes[end].width + gap;
      end++;
    }
    const line = boxes.slice(start, end);
    const tallest = Math.max(...line.map((box) => box.height));
    let x = 0;
    for (const box of line) {
      places.push({ x, y: y + (tallest - box.height) / 2 });
      x += box.width + gap;
    }
    y += tallest + gap;
    start = end;
  }
  return { places, height: Math.max(0, y - gap) };
}

/** "Pães do bairro!" vira "paes-do-bairro.png". */
export function imageFileName(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${slug || 'tier-list'}.png`;
}

function names(data: TierImageData): string[] {
  return [...data.tiers, { label: 'Fora', items: data.pool }].flatMap((tier) => [
    tier.label,
    ...tier.items.map((item) => item.label),
  ]);
}

/** Capa que não carrega fica de fora do mapa, e o item sai com o nome. */
async function loadCovers(items: TierItem[], urlOf: (item: TierItem) => string | null) {
  const covers = new Map<TierItem, ImageBitmap>();
  await Promise.all(
    items.map(async (item) => {
      const url = urlOf(item);
      if (!url) {
        return;
      }
      try {
        const response = await fetch(url);
        if (response.ok) {
          covers.set(item, await createImageBitmap(await response.blob()));
        }
      } catch {
        // Sem a capa, o nome basta.
      }
    }),
  );
  return covers;
}

function layoutRow(
  tier: { label: string; items: TierItem[]; fill: string; ink: string },
  covers: Map<TierItem, ImageBitmap>,
  measureIn: (font: string) => Measure,
): Row {
  // O nome da categoria diminui até cada palavra caber inteira.
  let size = 40;
  const fits = (at: number) =>
    tier.label.split(/\s+/).every((word) => measureIn(display(at))(word) <= LABEL - 20);
  while (size > 16 && !fits(size)) {
    size -= 2;
  }
  const lines = wrapText(tier.label, LABEL - 20, measureIn(display(size)));

  const pieces = tier.items.map((item): Piece => {
    const cover = covers.get(item) ?? null;
    if (!cover) {
      return {
        label: item.label,
        cover,
        width: measureIn(text(24))(item.label) + 44,
        height: CHIP,
      };
    }
    // A mesma regra da tela: altura igual, proporção própria, com um limite nas pontas.
    const width = Math.min(
      Math.max((cover.width / cover.height) * COVER, COVER * 0.6),
      COVER * 1.8,
    );
    return { label: item.label, cover, width, height: COVER };
  });
  const { places, height } = flow(pieces, ITEMS, GAP);

  return {
    ...tier,
    size,
    lines,
    pieces,
    places,
    height: Math.max(height + 2 * INSET, lines.length * size * 1.15 + 2 * INSET, 88),
  };
}

function drawRow(pen: CanvasRenderingContext2D, row: Row, top: number): void {
  pen.fillStyle = row.fill;
  roundedBox(pen, MARGIN, top, LABEL, row.height, 8);
  pen.fill();
  pen.fillStyle = row.ink;
  pen.font = display(row.size);
  pen.textAlign = 'center';
  const step = row.size * 1.15;
  const first = top + row.height / 2 - ((row.lines.length - 1) * step) / 2;
  row.lines.forEach((line, index) => pen.fillText(line, MARGIN + LABEL / 2, first + index * step));
  pen.textAlign = 'left';

  const left = MARGIN + LABEL + GAP;
  pen.fillStyle = STRIP;
  roundedBox(pen, left, top, ITEMS + 2 * INSET, row.height, 8);
  pen.fill();

  const content = Math.max(
    0,
    ...row.places.map((place, index) => place.y + row.pieces[index].height),
  );
  const offset = top + (row.height - content) / 2;
  row.pieces.forEach((piece, index) => {
    drawPiece(pen, piece, left + INSET + row.places[index].x, offset + row.places[index].y);
  });
}

function drawPiece(pen: CanvasRenderingContext2D, piece: Piece, x: number, y: number): void {
  const { cover, width, height } = piece;
  if (!cover) {
    pen.fillStyle = '#2a3448';
    roundedBox(pen, x, y, width, height, height / 2);
    pen.fill();
    pen.fillStyle = INK;
    pen.font = text(24);
    pen.fillText(piece.label, x + 22, y + height / 2 + 1);
    return;
  }
  // Equivale a `object-fit: cover`: recorta do original a parte com a proporção da caixa.
  const scale = Math.max(width / cover.width, height / cover.height);
  const w = width / scale;
  const h = height / scale;
  pen.save();
  roundedBox(pen, x, y, width, height, 8);
  pen.clip();
  pen.fillStyle = '#1c2639'; // aparece atrás de imagem com transparência
  pen.fill();
  pen.drawImage(cover, (cover.width - w) / 2, (cover.height - h) / 2, w, h, x, y, width, height);
  pen.restore();
}

/** A marca, com o mesmo traçado de BrandMark, e o endereço do site. */
function drawFooter(pen: CanvasRenderingContext2D, site: string, middle: number): void {
  pen.save();
  pen.translate(MARGIN, middle - 18);
  pen.scale(36 / 84, 36 / 84);
  pen.translate(-8, -9);
  pen.lineWidth = 7;
  pen.lineCap = 'round';
  pen.strokeStyle = INK;
  pen.stroke(
    new Path2D(
      'M74.7 25.3C63.8 14.4 46.5 11.8 32.8 18.8C17.7 26.5 10.6 44.6 15.3 61.2C20.4 79.1 38.3 90.2 56.4 86.9C69.6 84.5 80.8 75.1 85.4 62.7',
    ),
  );
  pen.strokeStyle = SIGNAL;
  pen.stroke(new Path2D('M74.7 25.3C81.8 32.4 85.7 42.1 85.3 51.8'));
  for (const [x, y, radius, color] of [
    [74.7, 25.3, 6.5, SIGNAL],
    [15.5, 61.2, 4.5, INK],
  ] as const) {
    pen.fillStyle = color;
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fill();
  }
  pen.restore();

  pen.fillStyle = INK;
  pen.font = display(24);
  pen.letterSpacing = '4px';
  pen.fillText('ORBIA', MARGIN + 50, middle + 1);
  pen.letterSpacing = '0px';

  pen.fillStyle = SOFT;
  pen.font = text(22);
  pen.textAlign = 'right';
  pen.fillText(site, WIDTH - MARGIN, middle + 1);
  pen.textAlign = 'left';
}

function roundedBox(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  pen.beginPath();
  pen.roundRect(x, y, width, height, radius);
}
