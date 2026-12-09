/**
 * Reglas de la ficha pública de un curso (precios, facilidades, imagen).
 * Funciones puras para poder probarlas sin BD.
 */
export const COURSE_AREAS = ['programacion', 'ia', 'ciberseguridad', 'kids'] as const;
export type CourseArea = (typeof COURSE_AREAS)[number];

/** Íconos permitidos (Font Awesome 6). La clave es la clase completa. */
export const COURSE_ICONS: Record<string, string> = {
  'fa-solid fa-book': 'Libro',
  'fa-brands fa-python': 'Python',
  'fa-solid fa-brain': 'Cerebro (IA)',
  'fa-solid fa-robot': 'Robot',
  'fa-solid fa-microchip': 'Chip',
  'fa-solid fa-shield-halved': 'Escudo (seguridad)',
  'fa-solid fa-code': 'Código',
  'fa-solid fa-database': 'Base de datos',
  'fa-solid fa-chart-line': 'Gráfico (datos)',
  'fa-solid fa-cloud': 'Nube',
  'fa-solid fa-puzzle-piece': 'Pieza (Scratch)',
  'fa-solid fa-gamepad': 'Control de juego',
  'fa-solid fa-rocket': 'Cohete',
  'fa-solid fa-laptop-code': 'Laptop',
};

export interface PaymentPlan {
  /** Número de cuotas. */
  n: number;
  /** Monto de cada cuota (céntimos). */
  amountCents: number;
  /** Reserva inicial (céntimos), si la facilidad la tiene. */
  depositCents?: number;
}

export function planTotal(p: PaymentPlan): number {
  return (p.depositCents ?? 0) + p.n * p.amountCents;
}

/** Errores de precio/facilidades (lista vacía = válido). */
export function validatePricing(priceCents: number, regularPriceCents: number | null | undefined, plans: PaymentPlan[]): string[] {
  const errors: string[] = [];
  if (regularPriceCents != null && regularPriceCents <= priceCents) {
    errors.push('El precio regular debe ser mayor que el precio especial (o déjalo vacío si no hay descuento).');
  }
  plans.forEach((p, i) => {
    const total = planTotal(p);
    if (total !== priceCents) {
      errors.push(`La facilidad ${i + 1} suma S/ ${(total / 100).toFixed(2)} y debe sumar el precio especial S/ ${(priceCents / 100).toFixed(2)}.`);
    }
  });
  return errors;
}

/** Slug para la URL (programa.html?c=<slug>): minúsculas, sin tildes ni símbolos. */
export function slugifyCourse(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

// ───────────── Imagen ─────────────

/** Indicaciones que también muestra el panel. */
export const COURSE_IMAGE_RULES = {
  formats: ['image/jpeg', 'image/png', 'image/webp'] as const,
  maxBytes: 2 * 1024 * 1024,
  minWidth: 800,
  minHeight: 450,
  // Tope de seguridad: un PNG de 2 MB puede declarar decenas de miles de píxeles y agotar la memoria al convertirlo.
  maxWidth: 6000,
  maxHeight: 4000,
  recommended: '1200 × 675 px (16:9)',
  minRatio: 1.5,
  maxRatio: 2.0,
};

export interface ImageInfo {
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  width: number;
  height: number;
}

/** Lee formato y dimensiones de los bytes reales (no confía en el nombre ni en el Content-Type). */
export function readImageInfo(buf: Buffer): ImageInfo | null {
  if (buf.length < 30) return null;
  // PNG: firma + IHDR
  if (buf.readUInt32BE(0) === 0x89504e47 && buf.toString('ascii', 12, 16) === 'IHDR') {
    return { mime: 'image/png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // WebP: RIFF....WEBP + VP8 / VP8L / VP8X
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8 ' && buf.length >= 30) {
      return { mime: 'image/webp', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === 'VP8L' && buf.length >= 25) {
      const b = buf.readUInt32LE(21);
      return { mime: 'image/webp', width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X' && buf.length >= 30) {
      return { mime: 'image/webp', width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
    }
    return null;
  }
  // JPEG: buscar un marcador SOF (C0–CF salvo C4, C8, CC)
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { mime: 'image/jpeg', height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  }
  return null;
}

/** Errores de la imagen del curso (lista vacía = válida). */
export function validateCourseImage(size: number, info: ImageInfo | null): string[] {
  const r = COURSE_IMAGE_RULES;
  if (!info) return ['Formato no admitido. Usa JPG, PNG o WebP.'];
  const errors: string[] = [];
  if (size > r.maxBytes) errors.push(`La imagen pesa ${(size / 1024 / 1024).toFixed(1)} MB; el máximo es 2 MB.`);
  if (info.width < r.minWidth || info.height < r.minHeight) {
    errors.push(`La imagen mide ${info.width} × ${info.height} px; el mínimo es ${r.minWidth} × ${r.minHeight} px (recomendado ${r.recommended}).`);
  }
  if (info.width > r.maxWidth || info.height > r.maxHeight) {
    errors.push(`La imagen mide ${info.width} × ${info.height} px; el máximo es ${r.maxWidth} × ${r.maxHeight} px (recomendado ${r.recommended}).`);
  }
  const ratio = info.width / info.height;
  if (ratio < r.minRatio || ratio > r.maxRatio) {
    errors.push(`La imagen debe ser horizontal, cercana a 16:9 (por ejemplo ${r.recommended}); la tuya es ${info.width} × ${info.height} px.`);
  }
  return errors;
}
