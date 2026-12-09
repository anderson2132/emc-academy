import type { NextFunction, Request, Response } from 'express';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CourseContentService } from '../courses/course-content.service';
import { injectCatalog, portalPageFor } from './seo.render';

/**
 * Páginas del portal con el catálogo de cursos incluido (ver injectCatalog).
 * Va antes del sitio estático; si algo falla, deja pasar al estático (catalog.js pedirá /courses).
 */
export function portalPages(content: CourseContentService, publicDir: string) {
  const templates = new Map<string, Promise<string>>();
  const load = (file: string) => {
    let t = templates.get(file);
    if (!t) {
      t = readFile(join(publicDir, file), 'utf8');
      templates.set(file, t);
      t.catch(() => templates.delete(file));
    }
    return t;
  };

  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const file = portalPageFor(req.path);
    if (!file) return next();
    try {
      const [html, catalog] = await Promise.all([load(file), content.publicList()]);
      // Sin caché en el navegador: el HTML lleva precios y cursos al día (pesa ~5 KB comprimido).
      res.setHeader('Cache-Control', 'no-cache');
      res.type('html').send(injectCatalog(html, catalog));
    } catch {
      next();
    }
  };
}
