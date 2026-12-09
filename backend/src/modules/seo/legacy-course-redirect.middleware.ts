import type { NextFunction, Request, Response } from 'express';
import { legacyCourseTarget } from './seo.render';

/**
 * /programa.html?c=python → 301 /cursos/python. Va antes del sitio estático (main.ts),
 * que de otro modo serviría programa.html sin datos del curso.
 */
export function legacyCourseRedirect() {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const target = legacyCourseTarget(req.path, req.query.c);
    if (!target) return next();
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.redirect(301, target);
  };
}
