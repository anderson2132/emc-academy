import { maskEmail } from './mail.template';

describe('maskEmail', () => {
  it('oculta la parte local del correo', () => {
    expect(maskEmail('ana.perez@gmail.com')).toBe('an***@gmail.com');
    expect(maskEmail('a@x.pe')).toBe('a***@x.pe');
  });
  it('no deja pasar valores que no son correos', () => {
    expect(maskEmail('sin-arroba')).toBe('***');
  });
});
