import { buildSitemap, clip, courseJsonLd, injectCatalog, legacyCourseTarget, portalPageFor, renderCoursePage, type SeoCourse } from './seo.render';

const SITE = 'https://www.emcacademy.pe';
const TEMPLATE = `<!DOCTYPE html><html lang="es"><head>
  <title>Programa | EMC Academy</title>
  <meta name="description" content="Detalle del programa.">
  <link rel="icon" href="assets/img/isotipo.jpeg">
  <link rel="stylesheet" href="css/styles.css?v=1">
</head>
<body data-page="programa" data-root="">
<main id="main"><div id="program"></div></main>
<script src="js/main.js?v=1"></script>
</body></html>`;

const python: SeoCourse = {
  slug: 'python',
  name: 'Python Aplicado a la IA',
  line: 'programas',
  summary: 'Aprende Python desde cero <con> proyectos de IA.',
  description: null,
  totalHours: 60,
  priceCents: 42000,
  currency: 'PEN',
  modules: [{ title: 'Fundamentos' }, { title: 'Pandas' }],
  imageUrl: '/courses/python/image?v=123',
  imageAlt: 'Portada de Python',
};

describe('renderCoursePage', () => {
  const html = renderCoursePage(TEMPLATE, python, SITE, 'python');

  it('pone título, descripción y URL canónica del curso', () => {
    expect(html).toContain('<title>Python Aplicado a la IA · Curso online en vivo | EMC Academy</title>');
    expect(html).toContain('<meta name="description" content="Aprende Python desde cero &lt;con&gt; proyectos de IA.">');
    expect(html).toContain('<link rel="canonical" href="https://www.emcacademy.pe/cursos/python">');
  });

  it('agrega la vista previa para redes con la imagen del curso', () => {
    expect(html).toContain('<meta property="og:image" content="https://www.emcacademy.pe/courses/python/image?v=123">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
  });

  it('vuelve absolutas las rutas de css/js/assets y marca el curso en <body>', () => {
    expect(html).toContain('href="/css/styles.css?v=1"');
    expect(html).toContain('src="/js/main.js?v=1"');
    expect(html).toContain('href="/assets/img/isotipo.jpeg"');
    expect(html).toContain('data-root="/" data-slug="python"');
  });

  it('incluye datos estructurados Course sin permitir cerrar la etiqueta <script>', () => {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => m[1]);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).not.toContain('<');
    const course = JSON.parse(blocks[0]);
    expect(course['@type']).toBe('Course');
    expect(course.offers[0]).toMatchObject({ price: '420.00', priceCurrency: 'PEN' });
    expect(course.hasCourseInstance[0].courseWorkload).toBe('PT60H');
  });

  it('deja título y resumen en el HTML para quien no ejecuta JS', () => {
    expect(html).toContain('<h1>Python Aplicado a la IA</h1>');
  });

  it('curso inexistente: noindex y sin datos del curso', () => {
    const nf = renderCoursePage(TEMPLATE, null, SITE, 'no-existe');
    expect(nf).toContain('<meta name="robots" content="noindex">');
    expect(nf).not.toContain('canonical');
    expect(nf).toContain('data-slug="no-existe"');
  });

  it('escapa un slug malicioso en el atributo', () => {
    expect(renderCoursePage(TEMPLATE, null, SITE, '"><script>')).not.toContain('"><script>');
  });
});

describe('courseJsonLd', () => {
  it('kids: la ruta de migas pasa por Kids & Teens y usa la imagen por defecto sin portada', () => {
    const [course, crumbs] = courseJsonLd({ ...python, line: 'kids', imageUrl: null }, SITE) as Record<string, any>[];
    expect(course.image).toBe(`${SITE}/assets/img/og-emc-academy.png`);
    expect(crumbs.itemListElement[1].name).toBe('Kids & Teens');
  });
});

describe('clip', () => {
  it('corta en palabra completa y agrega puntos suspensivos', () => {
    const out = clip('palabra '.repeat(40), 50);
    expect(out.length).toBeLessThanOrEqual(50);
    expect(out.endsWith('palabra…')).toBe(true);
  });
  it('deja intacto un texto corto', () => expect(clip('  hola   mundo ')).toBe('hola mundo'));
});

describe('buildSitemap', () => {
  it('lista las páginas públicas y los cursos con fecha', () => {
    const xml = buildSitemap(SITE, [{ slug: 'python', updatedAt: new Date('2026-12-08T10:00:00Z') }]);
    expect(xml).toContain('<loc>https://www.emcacademy.pe/</loc>');
    expect(xml).toContain('<loc>https://www.emcacademy.pe/cursos/python</loc><lastmod>2026-12-08</lastmod>');
    expect(xml).not.toContain('campus');
  });
});

describe('legacyCourseTarget', () => {
  it('redirige programa.html?c= a la URL limpia', () => {
    expect(legacyCourseTarget('/programa.html', 'python')).toBe('/cursos/python');
    expect(legacyCourseTarget('/programa', 'kids-scratch')).toBe('/cursos/kids-scratch');
  });
  it('ignora otras rutas y slugs inválidos', () => {
    expect(legacyCourseTarget('/index.html', 'python')).toBeNull();
    expect(legacyCourseTarget('/programa.html', undefined)).toBeNull();
    expect(legacyCourseTarget('/programa.html', ['a', 'b'])).toBeNull();
    expect(legacyCourseTarget('/programa.html', '//evil.com')).toBeNull();
  });
});

describe('portalPageFor', () => {
  it('reconoce las páginas del portal con y sin .html', () => {
    expect(portalPageFor('/')).toBe('index.html');
    expect(portalPageFor('/programas')).toBe('programas.html');
    expect(portalPageFor('/kids-teens.html')).toBe('kids-teens.html');
  });
  it('deja pasar el campus, archivos y rutas desconocidas', () => {
    expect(portalPageFor('/campus/login.html')).toBeNull();
    expect(portalPageFor('/css/styles.css')).toBeNull();
    expect(portalPageFor('/programa.html')).toBeNull();
    expect(portalPageFor('/../etc/passwd')).toBeNull();
  });
});

describe('injectCatalog', () => {
  it('agrega el catálogo como bloque JSON en <head> sin permitir cerrar la etiqueta', () => {
    const out = injectCatalog('<html><head><title>x</title></head><body></body></html>', [{ name: '</script><script>alert(1)</script>' }]);
    const m = out.match(/<script type="application\/json" id="emc-catalog">(.*?)<\/script>\n<\/head>/);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1])[0].name).toBe('</script><script>alert(1)</script>');
  });
});
