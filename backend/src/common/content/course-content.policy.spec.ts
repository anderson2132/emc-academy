import { planTotal, readImageInfo, slugifyCourse, validateCourseImage, validatePricing } from './course-content.policy';

describe('validatePricing', () => {
  it('acepta facilidades que suman el precio especial', () => {
    expect(validatePricing(48000, 60000, [{ n: 2, amountCents: 24000 }, { depositCents: 10000, n: 2, amountCents: 19000 }])).toEqual([]);
    expect(validatePricing(65000, null, [])).toEqual([]);
  });
  it('rechaza facilidades que no cuadran y un precio regular menor o igual', () => {
    const errors = validatePricing(48000, 48000, [{ n: 2, amountCents: 25000 }]);
    expect(errors).toHaveLength(2);
    expect(errors[1]).toContain('S/ 500.00');
  });
  it('suma reserva + cuotas', () => {
    expect(planTotal({ depositCents: 10000, n: 2, amountCents: 20000 })).toBe(50000);
  });
});

describe('slugifyCourse', () => {
  it('quita tildes y símbolos', () => {
    expect(slugifyCourse('IA Generativa y Agentes Inteligentes')).toBe('ia-generativa-y-agentes-inteligentes');
    expect(slugifyCourse('  Programación con Python: ¡Nivel 2!  ')).toBe('programacion-con-python-nivel-2');
  });
});

/** Cabeceras mínimas con las dimensiones pedidas (suficiente para el lector). */
function png(w: number, h: number): Buffer {
  const b = Buffer.alloc(40);
  b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(0x0d0a1a0a, 4); b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b;
}
function jpeg(w: number, h: number): Buffer {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]);
  const sof = Buffer.alloc(11);
  sof[0] = 0xff; sof[1] = 0xc0; sof.writeUInt16BE(8, 2); sof[4] = 8; sof.writeUInt16BE(h, 5); sof.writeUInt16BE(w, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.alloc(20)]);
}
function webpVp8x(w: number, h: number): Buffer {
  const b = Buffer.alloc(40);
  b.write('RIFF', 0, 'ascii'); b.write('WEBP', 8, 'ascii'); b.write('VP8X', 12, 'ascii');
  b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3);
  return b;
}

describe('readImageInfo', () => {
  it('lee PNG, JPEG y WebP', () => {
    expect(readImageInfo(png(1200, 675))).toEqual({ mime: 'image/png', width: 1200, height: 675 });
    expect(readImageInfo(jpeg(1600, 900))).toEqual({ mime: 'image/jpeg', width: 1600, height: 900 });
    expect(readImageInfo(webpVp8x(1280, 720))).toEqual({ mime: 'image/webp', width: 1280, height: 720 });
  });
  it('rechaza otros formatos', () => {
    expect(readImageInfo(Buffer.from('GIF89a' + ' '.repeat(40)))).toBeNull();
  });
});

describe('validateCourseImage', () => {
  it('rechaza dimensiones enormes (posible imagen "bomba")', () => {
    const errors = validateCourseImage(1_500_000, { mime: 'image/png', width: 16000, height: 9000 });
    expect(errors.join(' ')).toContain('el máximo es 6000 × 4000 px');
  });
  it('acepta 1200×675 de 300 KB', () => {
    expect(validateCourseImage(300_000, { mime: 'image/jpeg', width: 1200, height: 675 })).toEqual([]);
  });
  it('rechaza peso, tamaño mínimo y proporción', () => {
    expect(validateCourseImage(3 * 1024 * 1024, { mime: 'image/png', width: 1200, height: 675 })[0]).toContain('2 MB');
    expect(validateCourseImage(100, { mime: 'image/png', width: 640, height: 360 })[0]).toContain('mínimo');
    expect(validateCourseImage(100, { mime: 'image/png', width: 1000, height: 1000 })[0]).toContain('horizontal');
    expect(validateCourseImage(100, null)[0]).toContain('Formato');
  });
});
