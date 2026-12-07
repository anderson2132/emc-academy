import type { NextFunction, Request, Response } from 'express';

/**
 * Redirige a la dirección principal (p. ej. emcacademy.pe → www.emcacademy.pe).
 * Solo actúa sobre los hosts listados: las sondas de salud de la plataforma y el
 * desarrollo local llegan con otros Host y pasan sin cambios.
 * GET/HEAD usan 301; el resto 308 para conservar método y cuerpo.
 */
export function canonicalHost(canonical: string | undefined, redirectHosts: string[]) {
  const from = new Set(redirectHosts.map((h) => h.toLowerCase()));
  return (req: Request, res: Response, next: NextFunction): void => {
    const host = (req.hostname || '').toLowerCase();
    if (!canonical || !from.has(host) || host === canonical.toLowerCase()) {
      next();
      return;
    }
    const status = req.method === 'GET' || req.method === 'HEAD' ? 301 : 308;
    res.redirect(status, `https://${canonical}${req.originalUrl}`);
  };
}
