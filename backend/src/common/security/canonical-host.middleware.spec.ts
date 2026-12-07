import type { NextFunction, Request, Response } from 'express';
import { canonicalHost } from './canonical-host.middleware';

function run(mw: ReturnType<typeof canonicalHost>, hostname: string, method = 'GET', originalUrl = '/campus/login?x=1') {
  const redirect = jest.fn();
  const next = jest.fn() as NextFunction;
  mw({ hostname, method, originalUrl } as Request, { redirect } as unknown as Response, next);
  return { redirect, next };
}

describe('canonicalHost', () => {
  const mw = canonicalHost('www.emcacademy.pe', ['emcacademy.pe', 'emcacad-api.example.azurecontainerapps.io']);

  it('redirige la raíz a www conservando ruta y query (301 en GET)', () => {
    const { redirect, next } = run(mw, 'emcacademy.pe');
    expect(redirect).toHaveBeenCalledWith(301, 'https://www.emcacademy.pe/campus/login?x=1');
    expect(next).not.toHaveBeenCalled();
  });

  it('usa 308 en métodos que modifican datos', () => {
    const { redirect } = run(mw, 'emcacademy.pe', 'POST', '/auth/login');
    expect(redirect).toHaveBeenCalledWith(308, 'https://www.emcacademy.pe/auth/login');
  });

  it('no toca la dirección principal ni hosts no listados (sondas, localhost)', () => {
    for (const h of ['www.emcacademy.pe', 'localhost', '10.0.0.5']) {
      const { redirect, next } = run(mw, h);
      expect(redirect).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalled();
    }
  });

  it('sin dirección principal configurada no hace nada', () => {
    const { redirect, next } = run(canonicalHost(undefined, ['emcacademy.pe']), 'emcacademy.pe');
    expect(redirect).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
  });
});
