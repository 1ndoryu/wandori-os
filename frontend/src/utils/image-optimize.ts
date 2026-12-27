/* wandori.os — Optimización de imágenes subidas
 * Reduce el peso de fondos de pantalla sin pérdida visible: reescala a un
 * máximo razonable para pantallas HiDPI y convierte a WebP de alta calidad.
 * Ante cualquier fallo devuelve el archivo original tal cual. */

export interface OptimizeImageOptions {
  /** Lado mayor máximo en píxeles (2560 cubre 1440p/4K con DPR). */
  readonly maxDimension?: number;
  /** Calidad WebP 0..1; 0.9 es visualmente sin pérdida en fotos. */
  readonly quality?: number;
}

const DEFAULT_MAX_DIMENSION = 2560;
const DEFAULT_QUALITY = 0.9;

function nombreWebp(nombre: string): string {
  const base = nombre.replace(/\.[^.]+$/, '').trim();
  return `${base || 'imagen'}.webp`;
}

export async function optimizeImageFile(
  file: File,
  options: OptimizeImageOptions = {},
): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return file;
  }
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const quality = options.quality ?? DEFAULT_QUALITY;

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const mayor = Math.max(bitmap.width, bitmap.height);
    const escala = Math.min(1, maxDimension / mayor);
    const ancho = Math.max(1, Math.round(bitmap.width * escala));
    const alto = Math.max(1, Math.round(bitmap.height * escala));
    const canvas = document.createElement('canvas');
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, ancho, alto);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/webp', quality);
    });
    if (!blob || blob.type !== 'image/webp') return file;
    /* Si no hubo reescalado y el WebP pesa más que el original, no se gana
     * nada: se conserva el archivo original. */
    if (escala === 1 && blob.size >= file.size) return file;
    return new File([blob], nombreWebp(file.name), {
      type: 'image/webp',
      lastModified: Date.now(),
    });
  } catch (error) {
    console.warn('[imagen] no se pudo optimizar; se sube el original', error);
    return file;
  }
}
