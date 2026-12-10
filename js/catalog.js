/* =========================================================
   EMC Academy — Catálogo de cursos desde el campus (API)
   Los cursos los editan Administradores y Editores de contenido en el campus.
   Este archivo los trae de la API y reemplaza los datos de respaldo de data.js
   (COURSES, PRICING, UPCOMING) antes de que layout.js y main.js dibujen la página.
   Si la API no responde (p. ej. copia en GitHub Pages), se usan los de data.js.
========================================================= */
window.EMC_CATALOG_READY = (function () {
  const host = location.hostname;
  const isLocal = ['localhost', '127.0.0.1'].includes(host);
  const isGithubPages = host.endsWith('github.io');
  if (isGithubPages) return Promise.resolve('respaldo');
  // Portal y API comparten origen en producción; en local la API corre en :3000.
  const API = isLocal ? `http://${host}:3000` : '';

  const toPortal = c => ({
    slug: c.slug,
    name: c.name,
    line: c.line === 'KIDS_TEENS' ? 'kids' : 'programas',
    area: c.area,
    level: c.level,
    tool: c.tool,
    icon: c.icon,
    tag: c.tag || (c.line === 'KIDS_TEENS' && c.level ? `Kids & Teens · Nivel ${c.level}` : 'Programa'),
    summary: c.summary,
    description: c.description,
    objective: c.objective || '',
    audience: c.audience || '',
    requirements: c.requirements || [],
    syllabus: (c.modules || []).map(m => m.title),
    format: { totalHours: c.totalHours, duration: c.durationLabel, sessions: c.sessions, sessionHours: c.sessionHours, perWeek: c.perWeek },
    image: c.imageUrl ? API + c.imageUrl : null,
    imageCard: c.imageCardUrl ? API + c.imageCardUrl : (c.imageUrl ? API + c.imageUrl : null),
    imageAlt: c.imageAlt || c.name
  });

  const toPricing = c => ({
    price: c.priceCents / 100,
    ...(c.regularPriceCents ? { regular: c.regularPriceCents / 100 } : {}),
    ...(c.discountLabel ? { discountLabel: c.discountLabel } : {}),
    ...(c.paymentPlans && c.paymentPlans.length
      ? { plans: c.paymentPlans.map(p => ({ n: p.n, amount: p.amountCents / 100, ...(p.depositCents ? { deposit: p.depositCents / 100 } : {}) })) }
      : {})
  });

  const apply = list => {
    if (!Array.isArray(list) || !list.length) throw new Error('catálogo vacío');
    // COURSES, PRICING y UPCOMING son const en data.js: se reemplaza su contenido.
    COURSES.splice(0, COURSES.length, ...list.map(toPortal));
    Object.keys(PRICING).forEach(k => delete PRICING[k]);
    list.forEach(c => { PRICING[c.slug] = toPricing(c); });
    // Próximo inicio = primer grupo programado en el campus (fecha YYYY-MM-DD y horario).
    UPCOMING.splice(0, UPCOMING.length, ...list.map(c => {
      const next = (c.nextStarts || [])[0];
      return { slug: c.slug, date: next ? next.date : null, schedule: next ? next.schedule : null };
    }));
    return 'api';
  };

  // En www.emcacademy.pe el servidor ya incluye el catálogo en el HTML: no hay que esperar a /courses.
  const embedded = document.getElementById('emc-catalog');
  if (embedded) {
    try { return Promise.resolve(apply(JSON.parse(embedded.textContent))); }
    catch (err) { console.warn('Catálogo incluido no válido; se pide a la API.', err.message); }
  }

  const ctrl = 'AbortController' in window ? new AbortController() : null;
  const timer = setTimeout(() => ctrl && ctrl.abort(), 8000);

  return fetch(`${API}/courses`, { signal: ctrl ? ctrl.signal : undefined, credentials: 'omit' })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then(apply)
    .catch(err => {
      console.warn('Catálogo: se usan los datos de respaldo (data.js).', err.message);
      return 'respaldo';
    })
    .finally(() => clearTimeout(timer));
})();
