// Prueba de carga (k6): simula visitantes nuevos del portal público.
// Cada iteración = un visitante que abre la portada (con CSS, JS, fuentes e imágenes),
// luego el catálogo y la ficha de un curso, con pausas de lectura entre páginas.
//
// Nota: las rutas de la API Nest (/cursos/:slug, /courses/*/image) tienen un límite de
// 120 peticiones/min POR IP. Toda la prueba sale de una sola IP (el runner de GitHub),
// así que ahí se esperan 429: se cuentan aparte y no se consideran fallas del servidor.
// Las páginas del portal y los estáticos no tienen ese límite y son la medida principal.
import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'https://www.emcacademy.pe';
const MAX_VUS = Number(__ENV.MAX_VUS || 300);
const STEP = __ENV.STEP || '1m';
const V = '20261209a';

const throttled = new Counter('throttled_429');
const pageTime = new Trend('page_load_ms', true);

// 200–399 y 429 (límite por IP esperado) no cuentan como fallas.
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 399 }, 429));

const levels = [10, 50, 100, 200, 300, 400, 500].filter((n) => n <= MAX_VUS);
export const options = {
  scenarios: {
    visitantes: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        ...levels.flatMap((n) => [{ duration: '15s', target: n }, { duration: STEP, target: n }]),
        { duration: '15s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    http_req_failed: [{ threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '20s' }],
    'http_req_duration{kind:page}': [{ threshold: 'p(95)<3000', abortOnFail: true, delayAbortEval: '20s' }],
    'http_req_duration{kind:asset}': ['p(95)<3000'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

const ASSETS = [
  `/css/fonts.css?v=${V}`, `/css/styles.css?v=${V}`, `/css/theme-portal.css?v=${V}`,
  `/js/data.js?v=${V}`, `/js/catalog.js?v=${V}`, `/js/layout.js?v=${V}`, `/js/main.js?v=${V}`,
  '/assets/fonts/inter-latin-v21.woff2', '/assets/fonts/sora-latin-v17.woff2',
];
const PAGES = ['/programas.html', '/kids-teens.html', '/nosotros.html', '/proximos-inicios.html', '/contacto.html'];

export function setup() {
  const r = http.get(`${BASE}/courses`);
  const slugs = r.status === 200 ? r.json().map((c) => c.slug).filter(Boolean) : [];
  if (!slugs.length) throw new Error(`/courses no devolvió cursos (status ${r.status})`);
  return { slugs };
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const result = (r, kind) => {
  if (r.status === 429) throttled.add(1, { kind });
};

function page(path) {
  const r = http.get(`${BASE}${path}`, { tags: { kind: 'page', name: path.startsWith('/cursos/') ? '/cursos/:slug' : path } });
  result(r, 'page');
  if (r.status !== 429) {
    check(r, { 'página 200': (x) => x.status === 200, 'contiene EMC Academy': (x) => (x.body || '').includes('EMC Academy') });
  }
  pageTime.add(r.timings.duration);
  return r;
}

export default function ({ slugs }) {
  group('portada', () => {
    page('/');
    const reqs = ASSETS.map((p) => ['GET', `${BASE}${p}`, null, { tags: { kind: 'asset', name: p.split('?')[0] } }]);
    // Imágenes de las tarjetas (ruta de la API, sujeta al límite por IP).
    slugs.slice(0, 6).forEach((s) =>
      reqs.push(['GET', `${BASE}/courses/${s}/image?s=card`, null, { tags: { kind: 'image', name: '/courses/:slug/image' } }]),
    );
    http.batch(reqs).forEach((r) => result(r, 'asset'));
  });
  sleep(1 + Math.random() * 2);

  group('catálogo', () => page(pick(PAGES)));
  sleep(1 + Math.random() * 2);

  group('curso', () => page(`/cursos/${pick(slugs)}`));
  sleep(1 + Math.random() * 2);
}
