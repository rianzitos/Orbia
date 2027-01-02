import { Service, inject } from '@angular/core';
import { AppError, toAppError } from './errors';
import type { TierItem } from './models';
import { Session } from './session';
import { SUPABASE } from './supabase';

export type Bucket = 'post-images' | 'avatars' | 'community-images';

export const ACCEPTED_IMAGES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024;

export interface StoredImage {
  path: string;
  width: number;
  height: number;
}

interface Drawing {
  blob: Blob;
  width: number;
  height: number;
}

/** Uma imagem já reduzida, pronta para enviar: a completa e a "-sm", que as listas carregam. */
export interface PreparedImage {
  full: Drawing;
  small: Drawing;
}

interface Sides {
  full: number;
  small: number;
}

const POST_SIDES: Sides = { full: 1600, small: 720 };
// Uma tier list pode ter 60 imagens, e cada uma aparece pequena. Guardar menos deixa a
// página leve e poupa o espaço gratuito do servidor.
const ITEM_SIDES: Sides = { full: 960, small: 480 };
const AVATAR_SIDE = 320;

/** As imagens de uma comunidade: a proporção (largura dividida pela altura) e o maior lado. */
const COMMUNITY_SHAPES = {
  banner: { ratio: 3, side: 1600 },
  icon: { ratio: 1, side: 320 },
};
export type CommunityImage = keyof typeof COMMUNITY_SHAPES;

/** Prepara, envia e localiza imagens. */
@Service()
export class Images {
  private readonly db = inject(SUPABASE);
  private readonly session = inject(Session);

  async uploadPostImage(file: File): Promise<StoredImage> {
    return this.send(await prepare(file, POST_SIDES));
  }

  /** Reduz a imagem de um item de tier list, sem enviar. A pequena já serve de prévia. */
  prepareItemImage(file: File): Promise<PreparedImage> {
    return prepare(file, ITEM_SIDES);
  }

  async send({ full, small }: PreparedImage): Promise<StoredImage> {
    const path = this.newPath(extensionOf(full.blob.type));
    await this.put('post-images', path, full.blob);
    await this.put('post-images', smallPath(path), small.blob);
    return { path, width: full.width, height: full.height };
  }

  async uploadAvatar(file: File): Promise<string> {
    const source = await decode(file);
    const image = await render(source, AVATAR_SIDE, 1);
    source.close();
    const path = this.newPath(extensionOf(image.blob.type));
    await this.put('avatars', path, image.blob);
    return path;
  }

  /** Recorta e reduz o banner ou o ícone de uma comunidade, sem enviar. Já serve de prévia. */
  async prepareCommunityImage(file: File, kind: CommunityImage): Promise<Blob> {
    const { ratio, side } = COMMUNITY_SHAPES[kind];
    const source = await decode(file);
    const image = await render(source, side, ratio);
    source.close();
    return image.blob;
  }

  /** Vai para a pasta da comunidade, e não a de quem envia: outra pessoa pode cuidar dela depois. */
  async uploadCommunityImage(communityId: string, image: Blob): Promise<string> {
    const path = this.newPath(extensionOf(image.type), communityId);
    await this.put('community-images', path, image);
    return path;
  }

  /**
   * Copia a imagem de uma tier list para a própria pasta. O servidor faz tudo por dentro, sem
   * baixar nada. Devolve null se a original não existe mais ou saiu do ar.
   */
  async copy(path: string): Promise<string | null> {
    const own = this.newPath(path.slice(path.lastIndexOf('.') + 1));
    const bucket = this.db.storage.from('post-images');
    const results = await Promise.all([
      bucket.copy(path, own),
      bucket.copy(smallPath(path), smallPath(own)),
    ]);
    const error = results.find((result) => result.error)?.error;
    if (!error) {
      return own;
    }
    await this.discard('post-images', [own]); // uma das duas pode ter sido copiada
    if ('statusCode' in error && error.statusCode === '404') {
      return null;
    }
    throw storageError(error, 'Não deu para copiar as imagens. Tente de novo.');
  }

  url(bucket: Bucket, path: string): string {
    return this.db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }

  smallUrl(path: string): string {
    return this.url('post-images', smallPath(path));
  }

  /** O endereço da imagem de um item, ou null se ele é só texto. */
  itemUrl(item: TierItem): string | null {
    return item.preview ?? (item.image_path ? this.smallUrl(item.image_path) : null);
  }

  /** Apaga sem reclamar: um arquivo órfão não deve impedir a pessoa de seguir. */
  async discard(bucket: Bucket, paths: string[]): Promise<void> {
    const targets = bucket === 'post-images' ? paths.flatMap((p) => [p, smallPath(p)]) : paths;
    if (targets.length > 0) {
      await this.db.storage.from(bucket).remove(targets);
    }
  }

  private newPath(extension: string, folder = this.session.userId()): string {
    return `${folder}/${crypto.randomUUID()}.${extension}`;
  }

  private async put(bucket: Bucket, path: string, blob: Blob): Promise<void> {
    const { error } = await this.db.storage
      .from(bucket)
      .upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
    if (error) {
      throw storageError(error, 'O envio da imagem falhou. Tente de novo.');
    }
  }
}

/** O Storage responde em inglês. Só a falta de internet tem um aviso próprio. */
export function storageError(error: Error, message: string): AppError {
  return /failed to fetch|network/i.test(error.message)
    ? toAppError(error)
    : new AppError(message, 'unknown', { cause: error });
}

function extensionOf(type: string): string {
  return type.replace('image/', '').replace('jpeg', 'jpg');
}

/** "a/b.webp" vira "a/b-sm.webp". */
export function smallPath(path: string): string {
  return path.replace(/(\.\w+)$/, '-sm$1');
}

/** Devolve a mensagem do problema, ou null se o arquivo serve. */
export function imageProblem(file: Pick<File, 'type' | 'size'>): string | null {
  if (!ACCEPTED_IMAGES.includes(file.type)) {
    return 'Use uma imagem JPEG, PNG ou WebP.';
  }
  if (file.size > MAX_ORIGINAL_BYTES) {
    return 'A imagem passa de 15 MB. Escolha uma menor.';
  }
  return null;
}

/** Tamanho final mantendo a proporção. Imagem pequena nunca é ampliada. */
export function fitWithin(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** A maior área central com a proporção pedida. */
export function cropTo(width: number, height: number, ratio: number) {
  const w = Math.min(width, height * ratio);
  const h = Math.min(height, width / ratio);
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

async function prepare(file: File, sides: Sides): Promise<PreparedImage> {
  const source = await decode(file);
  try {
    return { full: await render(source, sides.full), small: await render(source, sides.small) };
  } finally {
    source.close(); // uma foto aberta ocupa dezenas de MB
  }
}

async function decode(file: File): Promise<ImageBitmap> {
  const problem = imageProblem(file);
  if (problem) {
    throw new AppError(problem, 'invalid');
  }
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (cause) {
    throw new AppError(
      'Não conseguimos ler esta imagem. O arquivo pode estar corrompido.',
      'invalid',
      {
        cause,
      },
    );
  }
}

// Redesenhar num canvas reduz o peso e, de quebra, descarta os metadados da foto,
// que podem incluir o endereço de onde ela foi tirada.
async function render(
  source: ImageBitmap,
  maxSide: number,
  ratio = source.width / source.height,
): Promise<Drawing> {
  const area = cropTo(source.width, source.height, ratio);
  const { width, height } = fitWithin(area.w, area.h, maxSide);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d')!;
  pen.drawImage(source, area.x, area.y, area.w, area.h, 0, 0, width, height);

  const blob = await toBlob(canvas, 'image/webp', 0.86);
  // O Safari não gera WebP e devolve PNG, que ficaria enorme para uma foto.
  if (blob.type === 'image/webp') {
    return { blob, width, height };
  }
  // JPEG não tem transparência: sem um fundo, o logo recortado de alguém ficaria preto.
  pen.globalCompositeOperation = 'destination-over';
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, width, height);
  return { blob: await toBlob(canvas, 'image/jpeg', 0.86), width, height };
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new AppError('Não conseguimos preparar a imagem.'))),
      type,
      quality,
    );
  });
}
