import sharp from 'sharp';
import { optimizeCourseImage } from './course-image.optimize';

const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#3b6bff' } }).png().toBuffer();

describe('optimizeCourseImage', () => {
  it('convierte a WebP de 1200 px y genera la tarjeta de 640 px', async () => {
    const out = await optimizeCourseImage(await png(1920, 1080));
    expect(out.mime).toBe('image/webp');
    expect([out.width, out.height]).toEqual([1200, 675]);
    const thumb = await sharp(out.thumb).metadata();
    expect([thumb.format, thumb.width, thumb.height]).toEqual(['webp', 640, 360]);
    expect(out.size).toBe(out.data.length);
  });

  it('no agranda una imagen más pequeña que 1200 px', async () => {
    const out = await optimizeCourseImage(await png(800, 450));
    expect([out.width, out.height]).toEqual([800, 450]);
  });

  it('no decodifica imágenes de más de 24 megapíxeles', async () => {
    await expect(optimizeCourseImage(await png(7000, 4000))).rejects.toThrow(/pixel/i);
  });

  it('rechaza bytes que no son imagen', async () => {
    await expect(optimizeCourseImage(Buffer.from('no soy una imagen'))).rejects.toThrow();
  });
});
