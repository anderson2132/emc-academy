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

  const programas = COURSES.filter(c => c.line === 'programas');
  const kids = COURSES.filter(c => c.line === 'kids');

  const NAV = [
    { id: 'inicio', label: 'Inicio', href: 'index.html' },
    { id: 'nosotros', label: 'Nosotros', href: 'nosotros.html' },
    {
      id: 'programas', label: 'Programas', href: 'programas.html',
      children: programas.map(c => ({ label: c.name, href: courseUrl(c.slug), icon: c.icon }))
        .concat([{ label: 'Ver todos los programas', href: 'programas.html', icon: 'fa-solid fa-arrow-right' }])
    },
    {
      id: 'kids', label: 'Kids & Teens', href: 'kids-teens.html',
      children: kids.map(c => ({ label: `Nivel ${c.level} · ${c.name}`, href: courseUrl(c.slug), icon: c.icon }))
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
    const sub = item.children.map(ch =>
      `<li><a href="${R}${esc(ch.href)}"><i class="${esc(ch.icon)}" aria-hidden="true"></i>${esc(ch.label)}</a></li>`
    ).join('');
    return `
      <li class="has-dropdown">
        <a href="${R}${esc(item.href)}" class="nav-link"${active}>${esc(item.label)}
          <i class="fa-solid fa-chevron-down caret" aria-hidden="true"></i></a>
        <ul class="dropdown" id="dd-${item.id}">${sub}</ul>
      </li>`;
  }).join('');

  const header = `
    <a href="#main" class="skip-link">Saltar al contenido</a>
    <header class="site-header">
      <div class="container header-inner">
        ${logo}
        <nav class="main-nav" id="main-nav" aria-label="Principal">
          <ul class="nav-list">${navItems}</ul>
          <a href="${R}campus/login.html" class="btn btn-primary btn-sm nav-cta">
            <i class="fa-solid fa-graduation-cap" aria-hidden="true"></i> Campus Virtual
          </a>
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
  const footer = `
    <footer class="site-footer">
      <div class="container footer-grid">
        <div class="footer-brand">
          ${logo}
          <p>Formación tecnológica práctica, online y en vivo, para estudiantes, profesionales, niños y adolescentes.</p>
          <div class="social">
            <a href="${CONFIG.social.facebook}" aria-label="Facebook"><i class="fa-brands fa-facebook-f"></i></a>
            <a href="${CONFIG.social.instagram}" aria-label="Instagram"><i class="fa-brands fa-instagram"></i></a>
            <a href="${CONFIG.social.tiktok}" aria-label="TikTok"><i class="fa-brands fa-tiktok"></i></a>
            <a href="${CONFIG.social.linkedin}" aria-label="LinkedIn"><i class="fa-brands fa-linkedin-in"></i></a>
          </div>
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
        ${footerCol('Legal', [
          { label: 'Política de privacidad', href: '#' },
          { label: 'Términos y condiciones', href: '#' },
          { label: 'Libro de reclamaciones', href: '#' }
        ])}
      </div>
      <div class="container footer-bottom">
        <p>© ${year} EMC Academy. Todos los derechos reservados.</p>
        <p><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${CONFIG.location}</p>
      </div>
    </footer>
    <a class="whatsapp-float" href="https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent('Hola, quiero información sobre los cursos de EMC Academy')}"
       target="_blank" rel="noopener" aria-label="Escríbenos por WhatsApp">
      <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
    </a>`;

  document.body.insertAdjacentHTML('afterbegin', header);
  document.body.insertAdjacentHTML('beforeend', footer);

  // Cuando llega el catálogo del campus (catalog.js), se actualizan solo los enlaces a cursos.
  if (window.EMC_CATALOG_READY) {
    window.EMC_CATALOG_READY.then(source => {
      if (source !== 'api') return;
      const prog = COURSES.filter(c => c.line === 'programas');
      const kidsNow = COURSES.filter(c => c.line === 'kids');
      const item = (label, href, icon) => `<li><a href="${R}${esc(href)}"><i class="${esc(icon)}" aria-hidden="true"></i>${esc(label)}</a></li>`;
      const dp = document.getElementById('dd-programas');
      if (dp) dp.innerHTML = prog.map(c => item(c.name, courseUrl(c.slug), c.icon)).join('')
        + item('Ver todos los programas', 'programas.html', 'fa-solid fa-arrow-right');
      const dk = document.getElementById('dd-kids');
      if (dk) dk.innerHTML = kidsNow.map(c => item(`${c.level ? `Nivel ${c.level} · ` : ''}${c.name}`, courseUrl(c.slug), c.icon)).join('');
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

  /* Sombra del header al hacer scroll */
  const headerEl = document.querySelector('.site-header');
  const onScroll = () => headerEl.classList.toggle('scrolled', window.scrollY > 10);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();
