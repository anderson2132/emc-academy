import { escapeHtml, renderEmailHtml } from './mail.template';

describe('renderEmailHtml', () => {
  it('convierte una línea que es solo un enlace en botón y escapa el texto', () => {
    const html = renderEmailHtml('Verifica tu cuenta', 'Hola <Ana>,\n\nhttps://www.emcacademy.pe/campus/verificar?token=abc\n\nGracias.');
    expect(html).toContain('Hola &lt;Ana&gt;,');
    expect(html).toContain('href="https://www.emcacademy.pe/campus/verificar?token=abc"');
    expect(html).toContain('Abrir enlace');
    expect(html).toContain('<title>Verifica tu cuenta</title>');
  });

  it('deja clicables los enlaces dentro de un párrafo y respeta saltos de línea', () => {
    const html = renderEmailHtml('Aviso', 'Línea 1\nVisita https://www.emcacademy.pe hoy');
    expect(html).toContain('Línea 1<br>Visita <a href="https://www.emcacademy.pe"');
    expect(html).not.toContain('Abrir enlace');
  });

  it('escapa comillas y ampersands', () => {
    expect(escapeHtml(`a & "b" 'c'`)).toBe('a &amp; &quot;b&quot; &#39;c&#39;');
  });
});
