import sharp from 'sharp';
import { optimizeTeacherPhoto, validateTeacherPhoto } from './teacher-photo';

describe('foto de docente', () => {
  it('valida formato, peso y tamaño mínimo', () => {
    expect(validateTeacherPhoto(1000, null)).toEqual(['Formato no admitido. Usa JPG, PNG o WebP.']);
    expect(validateTeacherPhoto(3 * 1024 * 1024, { mime: 'image/jpeg', width: 800, height: 800 })).toContain('La foto pesa más de 2 MB.');
    expect(validateTeacherPhoto(1000, { mime: 'image/png', width: 800, height: 200 })[0]).toMatch(/muy pequeña/);
    expect(validateTeacherPhoto(1000, { mime: 'image/webp', width: 900, height: 1200 })).toEqual([]);
  });

  it('recorta a un cuadrado WebP de 480 px', async () => {
    const input = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#3355aa' } }).jpeg().toBuffer();
    const out = await optimizeTeacherPhoto(input);
    const meta = await sharp(out).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 480, 480]);
  });
});
