import sharp from 'sharp';
import { COURSE_IMAGE_OUTPUT } from './course-image.optimize';
import type { ImageInfo } from './course-content.policy';

/** Foto de docente: cuadrada, recortada al centro de interés, en WebP de 480 px (~25 KB). */
export const TEACHER_PHOTO_RULES = {
  formats: ['image/jpeg', 'image/png', 'image/webp'] as const,
  maxBytes: 2 * 1024 * 1024,
  minSide: 300,
  maxWidth: 6000,
  maxHeight: 6000,
  output: { mime: 'image/webp', size: 480, quality: 80 },
  recommended: 'foto cuadrada o vertical de al menos 600 × 600 px',
} as const;

export function validateTeacherPhoto(size: number, info: ImageInfo | null): string[] {
  const r = TEACHER_PHOTO_RULES;
  if (!info) return ['Formato no admitido. Usa JPG, PNG o WebP.'];
  const errors: string[] = [];
  if (size > r.maxBytes) errors.push('La foto pesa más de 2 MB.');
  if (Math.min(info.width, info.height) < r.minSide) errors.push(`La foto es muy pequeña (mínimo ${r.minSide} × ${r.minSide} px).`);
  if (info.width > r.maxWidth || info.height > r.maxHeight) errors.push(`La foto es demasiado grande (máximo ${r.maxWidth} × ${r.maxHeight} px).`);
  return errors;
}

export async function optimizeTeacherPhoto(input: Buffer | Uint8Array): Promise<Buffer> {
  const o = TEACHER_PHOTO_RULES.output;
  return sharp(Buffer.from(input), { failOn: 'error', limitInputPixels: COURSE_IMAGE_OUTPUT.maxInputPixels })
    .rotate()
    .resize({ width: o.size, height: o.size, fit: 'cover', position: sharp.strategy.attention })
    .webp({ quality: o.quality, effort: 5 })
    .toBuffer();
}
