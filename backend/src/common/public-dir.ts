import { join } from 'node:path';

/**
 * Carpeta del frontend estático. En Docker se copia a /app/public (dist/common → ../../public);
 * en desarrollo local no existe y el frontend se sirve aparte.
 */
export const PUBLIC_DIR = join(__dirname, '..', '..', 'public');
