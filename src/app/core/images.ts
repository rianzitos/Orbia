import { Service, inject } from '@angular/core';
import { AppError, toAppError } from './errors';
import { Session } from './session';
import { SUPABASE } from './supabase';

export type Bucket = 'post-images' | 'avatars';

export const ACCEPTED_IMAGES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024;

export interface StoredImage {
  path: string;
  width: number;
  height: number;
}

const FULL_SIDE = 1600;
const SMALL_SIDE = 720;
const AVATAR_SIDE = 320;

/** Prepara, envia e localiza imagens. */
@Service()
export class Images {
  private readonly db = inject(SUPABASE);
  private readonly session = inject(Session);

  /** Envia duas versões: a completa e a "-sm", que é a que o feed carrega. */
  async uploadPostImage(file: File): Promise<StoredImage> {
    const source = await decode(file);
    const full = await render(source, FULL_SIDE);
    const small = await render(source, SMALL_SIDE);
    source.close();

    const path = this.newPath(full.blob.type);
    await this.put('post-images', path, full.blob);
    await this.put('post-images', smallPath(path), small.blob);
    return { path, width: full.width, height: full.height };
  }

  async uploadAvatar(file: File): Promise<string> {
    const source = await decode(file);
    const image = await render(source, AVATAR_SIDE, 'square');
    source.close();
    const path = this.newPath(image.blob.type);
    await this.put('avatars', path, image.blob);
    return path;
  }

  url(bucket: Bucket, path: string): string {
    return this.db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }

  smallUrl(path: string): string {
    return this.url('post-images', smallPath(path));
  }

  /** Apaga sem reclamar: um arquivo órfão não deve impedir a pessoa de seguir. */
  async discard(bucket: Bucket, paths: string[]): Promise<void> {
    const targets = bucket === 'post-images' ? paths.flatMap((p) => [p, smallPath(p)]) : paths;
    if (targets.length > 0) {
      await this.db.storage.from(bucket).remove(targets);
    }
  }

  private newPath(type: string): string {
    const extension = type.replace('image/', '').replace('jpeg', 'jpg');
    return `${this.session.userId()}/${crypto.randomUUID()}.${extension}`;
  }

  private async put(bucket: Bucket, path: string, blob: Blob): Promise<void> {
    const { error } = await this.db.storage
      .from(bucket)
      .upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
    if (error) {
      throw /failed to fetch|network/i.test(error.message)
        ? toAppError(error)
        : new AppError('O envio da imagem falhou. Tente de novo.', 'unknown', { cause: error });
    }
  }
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
async function render(source: ImageBitmap, maxSide: number, crop?: 'square') {
  const side = Math.min(source.width, source.height);
  const area =
    crop === 'square'
      ? { x: (source.width - side) / 2, y: (source.height - side) / 2, w: side, h: side }
      : { x: 0, y: 0, w: source.width, h: source.height };
  const { width, height } = fitWithin(area.w, area.h, maxSide);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(source, area.x, area.y, area.w, area.h, 0, 0, width, height);

  const blob = await toBlob(canvas, 'image/webp', 0.86);
  // O Safari não gera WebP e devolve PNG, que ficaria enorme para uma foto.
  const usable = blob.type === 'image/webp' ? blob : await toBlob(canvas, 'image/jpeg', 0.86);
  return { blob: usable, width, height };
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
