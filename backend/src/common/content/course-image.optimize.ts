import sharp from 'sharp';

/**
 * Imagen del curso lista para la web: se valida el original (course-content.policy) y se guarda
 * convertida a WebP. La de 1200 px es para la ficha y redes; la de 640 px, para las tarjetas.
 * Un PNG de 2 MB queda en ~100 KB (ficha) y ~40 KB (tarjeta).
 */
export const COURSE_IMAGE_OUTPUT = {
  mime: 'image/webp',
  width: 1200,
  thumbWidth: 640,
  quality: 80,
  thumbQuality: 74,
  /** Máximo de píxeles a decodificar (6000 × 4000 = 24 MP): evita agotar la memoria con imágenes "bomba". */
  maxInputPixels: 24_000_000,
} as const;

export interface OptimizedCourseImage {
  mime: string;
  data: Buffer;
  thumb: Buffer;
  width: number;
  height: number;
  size: number;
}

export async function optimizeCourseImage(input: Buffer | Uint8Array): Promise<OptimizedCourseImage> {
  const o = COURSE_IMAGE_OUTPUT;
  // rotate(): respeta la orientación EXIF de fotos de celular. Los metadatos no se copian.
  const base = sharp(Buffer.from(input), { failOn: 'error', limitInputPixels: o.maxInputPixels }).rotate();
  const main = await base.clone()
    .resize({ width: o.width, withoutEnlargement: true })
    .webp({ quality: o.quality, effort: 5 })
    .toBuffer({ resolveWithObject: true });
  const thumb = await base.clone()
    .resize({ width: o.thumbWidth, withoutEnlargement: true })
    .webp({ quality: o.thumbQuality, effort: 5 })
    .toBuffer();
  return { mime: o.mime, data: main.data, thumb, width: main.info.width, height: main.info.height, size: main.data.length };
}
