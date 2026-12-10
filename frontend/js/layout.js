/* =========================================================
   EMC Academy — Header, footer y elementos comunes
   Cada página define <body data-page="..." data-root="">
   (data-root="../" en subcarpetas como /campus).
========================================================= */
(function () {
  const R = document.body.dataset.root || '';
  // Los nombres de curso vienen del editor del campus: siempre se escapan al insertarlos como HTML.
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  // Íconos (Font Awesome): el HTML los precarga sin bloquear la página; aquí se aplican.
  const faHref = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css';
  if (!document.querySelector(`link[rel="stylesheet"][href="${faHref}"]`)) {
    const fa = document.createElement('link');
    fa.rel = 'stylesheet'; fa.href = faHref; fa.crossOrigin = 'anonymous';
    document.head.appendChild(fa);
  }
  const page = document.body.dataset.page || '';
  // Portal público (tema híbrido) vs. campus: el campus no lleva barra superior, cierre comercial ni selector de WhatsApp.
  const portal = !!document.querySelector('link[href*="theme-portal.css"]');

  const programas = COURSES.filter(c => c.line === 'programas');
  // Menú desplegable: cada curso con su resumen corto, para elegir sin abrir la ficha.
  const short = t => { t = String(t || ''); return t.length > 80 ? t.slice(0, 78).replace(/\s+\S*$/, '') + '…' : t; };
  const programItems = list => list.map(c => ({ label: c.name, href: courseUrl(c.slug), icon: c.icon, desc: short(c.summary) }))
    .concat([{ label: 'Ver todos los programas', href: 'programas.html', icon: 'fa-solid fa-arrow-right', all: true }]);
  const kidsItems = list => list.map(c => ({ label: `${c.level ? `Nivel ${c.level} · ` : ''}${c.name}`, href: courseUrl(c.slug), icon: c.icon, desc: short(c.tool || c.summary) }))
    .concat([{ label: 'Conoce la ruta Kids & Teens', href: 'kids-teens.html', icon: 'fa-solid fa-arrow-right', all: true }]);
  const ddItem = ch => `<li${ch.all ? ' class="dd-all"' : ''}><a href="${R}${esc(ch.href)}"><i class="${esc(ch.icon)}" aria-hidden="true"></i>`
    + `<span><strong>${esc(ch.label)}</strong>${ch.desc ? `<small>${esc(ch.desc)}</small>` : ''}</span></a></li>`;
  const kids = COURSES.filter(c => c.line === 'kids');

  const NAV = [
    { id: 'inicio', label: 'Inicio', href: 'index.html' },
    { id: 'nosotros', label: 'Nosotros', href: 'nosotros.html' },
    {
      id: 'programas', label: 'Programas', href: 'programas.html',
      children: programItems(programas)
    },
    {
      id: 'kids', label: 'Kids & Teens', href: 'kids-teens.html',
      children: kidsItems(kids)
    },
    { id: 'inicios', label: 'Próximos inicios', href: 'proximos-inicios.html' },
    { id: 'contacto', label: 'Contacto', href: 'contacto.html' }
  ];

  const logo = `
    <a href="${R}index.html" class="logo" aria-label="EMC Academy — Inicio">
      <span class="logo-mark">
        <img src="${R}assets/img/emc-white.png" alt="" width="84" height="32">
        <svg class="logo-arrows" viewBox="0 0 40 40" aria-hidden="true">
          <path d="M4 14 L20 20 L20 34" fill="none" stroke="#f4f7fc" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M16 6 L34 13 L34 30" fill="none" stroke="#1e6bff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </span>
      <span class="logo-text">ACADEMY</span>
    </a>`;

  const navItems = NAV.map(item => {
    const active = item.id === page ? ' aria-current="page"' : '';
    if (!item.children) {
      return `<li><a href="${R}${esc(item.href)}" class="nav-link"${active}>${esc(item.label)}</a></li>`;
    }
    const sub = item.children.map(ddItem).join('');
    return `
      <li class="has-dropdown">
        <a href="${R}${esc(item.href)}" class="nav-link"${active}>${esc(item.label)}
          <i class="fa-solid fa-chevron-down caret" aria-hidden="true"></i></a>
        <ul class="dropdown" id="dd-${item.id}">${sub}</ul>
      </li>`;
  }).join('');

  const real = u => u && u !== '#';
  const socials = [['facebook', 'fa-facebook-f', 'Facebook'], ['instagram', 'fa-instagram', 'Instagram'], ['tiktok', 'fa-tiktok', 'TikTok'], ['linkedin', 'fa-linkedin-in', 'LinkedIn']]
    .filter(([k]) => real(CONFIG.social[k]))
    .map(([k, icon, name]) => `<a href="${esc(CONFIG.social[k])}" target="_blank" rel="noopener" aria-label="${name}"><i class="fa-brands ${icon}" aria-hidden="true"></i></a>`).join('');
  const waLink = text => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;

  const topbar = `
    <div class="topbar">
      <div class="container topbar-inner">
        <p class="topbar-msg"><i class="fa-solid fa-video" aria-hidden="true"></i> Clases 100% online en vivo desde Perú</p>
        <ul class="topbar-links">
          ${CONFIG.hours ? `<li class="tb-hours"><i class="fa-regular fa-clock" aria-hidden="true"></i> ${esc(CONFIG.hours)}</li>` : ''}
          <li><a href="${waLink('Hola, quiero información sobre EMC Academy.')}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> ${esc(CONFIG.whatsappLabel)}</a></li>
          <li><a href="${R}campus/login.html"><i class="fa-solid fa-graduation-cap" aria-hidden="true"></i> Campus Virtual</a></li>
          ${socials ? `<li class="tb-social">${socials}</li>` : ''}
        </ul>
      </div>
    </div>`;

  const header = `
    <a href="#main" class="skip-link">Saltar al contenido</a>
    ${portal ? topbar : ''}
    <header class="site-header">
      <div class="container header-inner">
        ${logo}
        <nav class="main-nav" id="main-nav" aria-label="Principal">
          <ul class="nav-list">${navItems}</ul>
          ${portal ? `<a href="${R}campus/login.html" class="btn btn-ghost btn-sm nav-campus">
            <i class="fa-solid fa-graduation-cap" aria-hidden="true"></i> Campus Virtual
          </a>
          <button type="button" class="btn btn-primary btn-sm nav-cta" data-wa-open>
            <i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Inscríbete
          </button>` : `<a href="${R}campus/login.html" class="btn btn-primary btn-sm nav-cta">
            <i class="fa-solid fa-graduation-cap" aria-hidden="true"></i> Campus Virtual
          </a>`}
        </nav>
        <button class="nav-toggle" aria-controls="main-nav" aria-expanded="false" aria-label="Abrir menú">
          <span></span><span></span><span></span>
        </button>
      </div>
    </header>`;

  const footerCol = (title, links, id = '') => `
    <div class="footer-col"${id ? ` id="${id}"` : ''}>
      <h3>${esc(title)}</h3>
      <ul>${links.map(l => `<li><a href="${R}${esc(l.href)}">${esc(l.label)}</a></li>`).join('')}</ul>
    </div>`;

  const year = new Date().getFullYear();
  const contact = [
    `<li><a href="${waLink('Hola, quiero información sobre EMC Academy.')}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> ${esc(CONFIG.whatsappLabel)}</a></li>`,
    `<li><a href="mailto:${esc(CONFIG.email)}"><i class="fa-regular fa-envelope" aria-hidden="true"></i> ${esc(CONFIG.email)}</a></li>`,
    CONFIG.hours ? `<li><span><i class="fa-regular fa-clock" aria-hidden="true"></i> ${esc(CONFIG.hours)}</span></li>` : '',
    `<li><span><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${esc(CONFIG.location)}</span></li>`
  ].join('');
  const waWidget = `
    <div class="wa-widget">
      <div class="wa-panel" id="wa-panel" role="dialog" aria-modal="false" aria-labelledby="wa-title" hidden>
        <div class="wa-panel-head">
          <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
          <div><strong id="wa-title">EMC Academy</strong><span>¿Sobre qué cursos quieres información?</span></div>
          <button type="button" class="wa-close" aria-label="Cerrar"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        </div>
        <ul class="wa-options">
          ${CONFIG.whatsappAudiences.map(a => `<li><a href="${waLink(a.text)}" target="_blank" rel="noopener" data-wa-audience="${esc(a.id)}">
            <i class="${esc(a.icon)}" aria-hidden="true"></i><span>${esc(a.label)}</span><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></a></li>`).join('')}
        </ul>
      </div>
      <button type="button" class="whatsapp-float" data-wa-open aria-controls="wa-panel" aria-expanded="false" aria-label="Escríbenos por WhatsApp">
        <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
      </button>
    </div>`;
  const preFooter = `
    <section class="pre-footer" aria-labelledby="pf-title">
      <div class="container pre-footer-inner">
        <div>
          <h2 id="pf-title">¡Sé parte de EMC Academy!</h2>
          <p>Elige tu curso y empieza a aprender con clases en vivo. Te ayudamos por WhatsApp.</p>
        </div>
        <div class="pre-footer-actions">
          <button type="button" class="btn btn-white" data-wa-open><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Quiero inscribirme</button>
          <a href="${R}programas.html" class="btn btn-ghost">Ver programas</a>
        </div>
      </div>
    </section>`;
  const footer = `
    ${portal ? preFooter : ''}
    <footer class="site-footer">
      <div class="container footer-grid">
        <div class="footer-brand">
          ${logo}
          <p>Formación tecnológica práctica, online y en vivo, para estudiantes, profesionales, niños y adolescentes.</p>
          ${socials ? `<div class="social">${socials}</div>` : ''}
        </div>
        ${footerCol('Programas', programas.map(c => ({ label: c.name, href: courseUrl(c.slug) })), 'fc-programas')}
        ${footerCol('Kids & Teens', kids.map(c => ({ label: c.name, href: courseUrl(c.slug) })), 'fc-kids')}
        ${footerCol('Academia', [
          { label: 'Nosotros', href: 'nosotros.html' },
          { label: 'Docentes', href: 'docentes.html' },
          { label: 'Próximos inicios', href: 'proximos-inicios.html' },
          { label: 'Contacto', href: 'contacto.html' },
          { label: 'Campus Virtual', href: 'campus/login.html' }
        ])}
        <div class="footer-col footer-contact">
          <h3>Contacto</h3>
          <ul>${contact}</ul>
        </div>
      </div>
      <div class="container footer-bottom">
        <p>© ${year} EMC Academy. Todos los derechos reservados.</p>
        <ul class="footer-legal">
          <li><a href="${R}privacidad.html">Política de privacidad</a></li>
          <li><a href="${R}terminos.html">Términos y condiciones</a></li>
          <li><a href="${R}libro-reclamaciones.html" class="libro-link"><i class="fa-solid fa-book" aria-hidden="true"></i> Libro de Reclamaciones</a></li>
        </ul>
      </div>
    </footer>
    ${portal ? waWidget : `<a class="whatsapp-float" href="${waLink('Hola, quiero información sobre los cursos de EMC Academy')}" target="_blank" rel="noopener" aria-label="Escríbenos por WhatsApp"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i></a>`}`;

  document.body.insertAdjacentHTML('afterbegin', header);
  document.body.insertAdjacentHTML('beforeend', footer);

  // Cuando llega el catálogo del campus (catalog.js), se actualizan solo los enlaces a cursos.
  if (window.EMC_CATALOG_READY) {
    window.EMC_CATALOG_READY.then(source => {
      if (source !== 'api') return;
      const prog = COURSES.filter(c => c.line === 'programas');
      const kidsNow = COURSES.filter(c => c.line === 'kids');
      const dp = document.getElementById('dd-programas');
      if (dp) dp.innerHTML = programItems(prog).map(ddItem).join('');
      const dk = document.getElementById('dd-kids');
      if (dk) dk.innerHTML = kidsItems(kidsNow).map(ddItem).join('');
      const links = list => list.map(c => `<li><a href="${R}${esc(courseUrl(c.slug))}">${esc(c.name)}</a></li>`).join('');
      const fp = document.querySelector('#fc-programas ul');
      if (fp) fp.innerHTML = links(prog);
      const fk = document.querySelector('#fc-kids ul');
      if (fk) fk.innerHTML = links(kidsNow);
    });
  }

  /* Enlaces a cursos escritos en el HTML (programa.html?c=…) → URL limpia donde el servidor la ofrece */
  if (CLEAN_COURSE_URLS) {
    document.querySelectorAll('a[href*="programa.html?c="]').forEach(a => {
      const slug = new URL(a.href).searchParams.get('c');
      if (slug) a.setAttribute('href', R + courseUrl(slug));
    });
  }

  /* Menú móvil */
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('main-nav');
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    toggle.setAttribute('aria-label', open ? 'Abrir menú' : 'Cerrar menú');
    nav.classList.toggle('open', !open);
    document.body.classList.toggle('menu-open', !open);
  });

  /* WhatsApp: el botón flotante, "Inscríbete" y el cierre de página abren el selector de público */
  const waPanel = document.getElementById('wa-panel');
  const waFloat = document.querySelector('.whatsapp-float');
  if (waPanel) {
  const setWa = open => {
    waPanel.hidden = !open;
    waFloat.setAttribute('aria-expanded', String(open));
    waFloat.classList.toggle('open', open);
    if (open) waPanel.querySelector('a').focus();
  };
  document.querySelectorAll('[data-wa-open]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    setWa(b === waFloat ? waPanel.hidden : true);
  }));
  waPanel.querySelector('.wa-close').addEventListener('click', () => { setWa(false); waFloat.focus(); });
  waPanel.addEventListener('click', e => e.stopPropagation());
  waPanel.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setWa(false)));
  document.addEventListener('click', () => { if (!waPanel.hidden) setWa(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !waPanel.hidden) { setWa(false); waFloat.focus(); } });
  }

  /* Sombra del header al hacer scroll */
  const headerEl = document.querySelector('.site-header');
  const onScroll = () => headerEl.classList.toggle('scrolled', window.scrollY > 10);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();
