/**
 * SEO del portal: la ficha de cada curso se entrega ya con título, descripción, vista previa para
 * redes (Open Graph) y datos estructurados (schema.org), porque WhatsApp/Facebook no ejecutan JS
 * y Google indexa mejor lo que viene en el HTML. Funciones puras: se prueban sin servidor.
 */

export const BRAND = 'EMC Academy';
export const DEFAULT_OG_IMAGE = '/assets/img/og-emc-academy.png';

/** Páginas públicas que van al sitemap (el campus no: tiene noindex). */
export const STATIC_PAGES: { path: string; priority: string; changefreq: string }[] = [
  { path: '/', priority: '1.0', changefreq: 'weekly' },
  { path: '/programas.html', priority: '0.9', changefreq: 'weekly' },
  { path: '/kids-teens.html', priority: '0.9', changefreq: 'weekly' },
  { path: '/proximos-inicios.html', priority: '0.8', changefreq: 'weekly' },
  { path: '/docentes.html', priority: '0.6', changefreq: 'monthly' },
  { path: '/nosotros.html', priority: '0.6', changefreq: 'monthly' },
  { path: '/contacto.html', priority: '0.5', changefreq: 'yearly' },
  { path: '/libro-reclamaciones.html', priority: '0.3', changefreq: 'yearly' },
  { path: '/privacidad.html', priority: '0.2', changefreq: 'yearly' },
  { path: '/terminos.html', priority: '0.2', changefreq: 'yearly' },
];

export interface SeoCourse {
  slug: string;
  name: string;
  line: string;
  level?: number | null;
  summary: string;
  description?: string | null;
  totalHours: number;
  priceCents: number;
  currency: string;
  modules?: { title: string }[];
  imageUrl?: string | null;
  imageAlt?: string | null;
}

export const coursePath = (slug: string) => `/cursos/${encodeURIComponent(slug)}`;

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

const escapeXml = escapeHtml;

/** Texto plano en una línea, cortado en palabra completa (Google muestra ~155 caracteres). */
export function clip(text: string, max = 155): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[\s,.;:]+$/, '')}…`;
}

export function courseTitle(c: SeoCourse): string {
  return c.line === 'kids'
    ? `${c.name} para niños y adolescentes · Curso online en vivo | ${BRAND}`
    : `${c.name} · Curso online en vivo | ${BRAND}`;
}

/** JSON dentro de <script>: se escapa "<" para que ningún texto pueda cerrar la etiqueta. */
const jsonLd = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

export function courseJsonLd(c: SeoCourse, site: string) {
  const url = site + coursePath(c.slug);
  const image = site + (c.imageUrl || DEFAULT_OG_IMAGE);
  const provider = { '@type': 'EducationalOrganization', name: BRAND, url: `${site}/` };
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: c.name,
      description: clip(c.description || c.summary, 500),
      url,
      image,
      inLanguage: 'es',
      provider,
      ...(c.modules?.length ? { syllabusSections: c.modules.map((m) => ({ '@type': 'Syllabus', name: m.title })) } : {}),
      offers: [{
        '@type': 'Offer',
        category: 'Paid',
        price: (c.priceCents / 100).toFixed(2),
        priceCurrency: c.currency || 'PEN',
        availability: 'https://schema.org/InStock',
        url,
      }],
      hasCourseInstance: [{
        '@type': 'CourseInstance',
        courseMode: 'Online',
        courseWorkload: `PT${c.totalHours}H`,
        inLanguage: 'es',
      }],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${site}/` },
        c.line === 'kids'
          ? { '@type': 'ListItem', position: 2, name: 'Kids & Teens', item: `${site}/kids-teens.html` }
          : { '@type': 'ListItem', position: 2, name: 'Programas', item: `${site}/programas.html` },
        { '@type': 'ListItem', position: 3, name: c.name, item: url },
      ],
    },
  ];
}

/** Rutas relativas de programa.html → absolutas, porque la ficha se sirve en /cursos/<slug>. */
const absolutizeAssets = (html: string) => html.replace(/(href|src)="(css|js|assets)\//g, '$1="/$2/');

/**
 * Ficha del curso a partir de programa.html. Con `course = null` entrega la página de
 * "no encontrado" con noindex (el JS muestra el mensaje).
 */
export function renderCoursePage(template: string, course: SeoCourse | null, site: string, slug: string): string {
  let html = absolutizeAssets(template).replace(
    /<body([^>]*)data-root="[^"]*"/,
    `<body$1data-root="/" data-slug="${escapeHtml(slug)}"`,
  );

  if (!course) {
    return html.replace('</head>', '  <meta name="robots" content="noindex">\n</head>');
  }

  const title = courseTitle(course);
  const description = clip(course.summary || course.description || '');
  const url = site + coursePath(course.slug);
  const image = site + (course.imageUrl || DEFAULT_OG_IMAGE);
  const imageAlt = course.imageAlt || course.name;
  const e = escapeHtml;

  html = html
    .replace(/<title>[^<]*<\/title>/, `<title>${e(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${e(description)}">`);

  const head = [
    `<link rel="canonical" href="${e(url)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${BRAND}">`,
    `<meta property="og:locale" content="es_PE">`,
    `<meta property="og:title" content="${e(`${course.name} | ${BRAND}`)}">`,
    `<meta property="og:description" content="${e(description)}">`,
    `<meta property="og:url" content="${e(url)}">`,
    `<meta property="og:image" content="${e(image)}">`,
    `<meta property="og:image:alt" content="${e(imageAlt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    ...courseJsonLd(course, site).map(jsonLd),
  ].map((l) => `  ${l}`).join('\n');
  html = html.replace('</head>', `${head}\n</head>`);

  // Contenido mínimo en el HTML (lo reemplaza el JS al cargar): título y resumen visibles sin JS.
  const fallback = `<div id="program"><section class="page-hero program-hero"><div class="container">`
    + `<h1>${e(course.name)}</h1><p class="lead">${e(course.summary)}</p></div></section></div>`;
  return html.replace('<div id="program"></div>', fallback);
}

export function buildSitemap(site: string, courses: { slug: string; updatedAt: Date }[]): string {
  const url = (loc: string, extra: string) => `  <url><loc>${escapeXml(loc)}</loc>${extra}</url>`;
  const lines = [
    ...STATIC_PAGES.map((p) => url(site + p.path, `<changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority>`)),
    ...courses.map((c) => url(site + coursePath(c.slug), `<lastmod>${c.updatedAt.toISOString().slice(0, 10)}</lastmod><priority>0.9</priority>`)),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join('\n')}\n</urlset>\n`;
}

/** /programa.html?c=python → /cursos/python (links viejos y compartidos). null si no aplica. */
export function legacyCourseTarget(path: string, slug: unknown): string | null {
  if (path !== '/programa.html' && path !== '/programa') return null;
  if (typeof slug !== 'string' || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  return coursePath(slug);
}

/** Páginas públicas que reciben el catálogo dentro del HTML (el campus no lo necesita). */
export const PORTAL_PAGES = new Set([
  'index.html', 'programas.html', 'kids-teens.html', 'proximos-inicios.html', 'docentes.html', 'nosotros.html', 'contacto.html',
  'libro-reclamaciones.html', 'privacidad.html', 'terminos.html',
]);

/** "/" → index.html, "/programas" → programas.html; null si no es una página del portal. */
export function portalPageFor(path: string): string | null {
  const name = path === '/' ? 'index.html' : path.replace(/^\//, '');
  const file = name.endsWith('.html') ? name : `${name}.html`;
  return PORTAL_PAGES.has(file) ? file : null;
}

/**
 * Inserta el catálogo como bloque de datos JSON (no ejecutable: la CSP lo permite).
 * catalog.js lo lee y así la página no espera una segunda petición a /courses.
 */
export function injectCatalog(html: string, catalog: unknown): string {
  const block = `<script type="application/json" id="emc-catalog">${JSON.stringify(catalog).replace(/</g, '\u003c')}</script>`;
  return html.replace('</head>', `  ${block}\n</head>`);
}
