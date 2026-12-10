/* =========================================================
   EMC Academy — Lógica de páginas (prototipo sin backend)
========================================================= */
(window.EMC_CATALOG_READY || Promise.resolve()).then(function () {
  const R = document.body.dataset.root || '';
  const page = document.body.dataset.page || '';
  const F = COURSE_FORMAT;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);

  const esc = s => String(s).replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  // ---------- Formato del curso (horas, duración, sesiones; null = por confirmar) ----------
  const fmt = c => ({
    totalHours: F.totalHours, duration: `${F.weeks} semanas`, sessions: F.sessions,
    sessionHours: F.sessionHours, perWeek: F.perWeek, ...(c.format || {})
  });
  const durationText = c => { const f = fmt(c); return f.duration ? `${f.totalHours} h · ${f.duration}` : f.sessions ? `${f.totalHours} h · ${f.sessions} sesiones` : `${f.totalHours} h`; };
  const classesText = c => { const f = fmt(c); return f.sessions ? (f.sessionHours ? `${f.sessions} de ${f.sessionHours} h` : `${f.sessions} sesiones`) : 'Por confirmar'; };
  const frequencyText = c => { const f = fmt(c); return f.perWeek ? `${f.perWeek} por semana` : 'Por confirmar'; };

  // ---------- Precios (PRICING en data.js) ----------
  const money = n => `${F.currency} ${Number.isInteger(n) ? n : n.toFixed(2)}`;
  const pricing = c => PRICING[c.slug] || { price: 0 };
  const discountPct = p => p.discountLabel || (p.regular ? Math.round((1 - p.price / p.regular) * 100) : 0);
  const planLabel = pl => pl.deposit
    ? `Reserva de ${money(pl.deposit)} + ${pl.n} cuotas de ${money(pl.amount)}`
    : `${pl.n} cuotas de ${money(pl.amount)}`;
  // Control de datos: cada facilidad debe sumar el precio especial.
  Object.entries(PRICING).forEach(([slug, p]) => (p.plans || []).forEach(pl => {
    const total = (pl.deposit || 0) + pl.n * pl.amount;
    if (total !== p.price) console.warn(`PRICING ${slug}: "${planLabel(pl)}" suma ${total}, no ${p.price}`);
  }));
  function enrollPrice(c) {
    const p = pricing(c);
    const plans = [`Pago completo: <strong>${money(p.price)}</strong>`, ...(p.plans || []).map(pl => esc(planLabel(pl)))];
    return `
      ${p.regular ? `<p class="price-off price-off-lg">${discountPct(p)}% de descuento</p><p class="price-regular">${money(p.regular)}</p>` : ''}
      <p class="enroll-price">${money(p.price)}</p>
      <p class="enroll-note">${p.regular ? `Programa completo · ahorras ${money(p.regular - p.price)}` : 'Programa completo · pago único'}</p>
      ${p.plans ? `<div class="pay-plans"><p class="pay-plans-title">Facilidades de pago</p><ul>${plans.map(x => `<li><i class="fa-solid fa-check" aria-hidden="true"></i><span>${x}</span></li>`).join('')}</ul></div>` : ''}`;
  }
  const findCourse = slug => COURSES.find(c => c.slug === slug);
  const waHref = text => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
  // La matrícula la hace el equipo (admin): el botón "Inscribirme" abre WhatsApp con el curso ya indicado.
  const enrollHref = c => waHref(`Hola, quiero inscribirme en el curso ${c.name}${c.line === 'kids' ? ' para mi hijo/a' : ''}.`);
  // Fechas de inicio: vienen como YYYY-MM-DD (día en Lima); se muestran como "lun. 12 ene. 2027".
  const startOf = slug => UPCOMING.find(x => x.slug === slug && x.date) || null;
  const dateText = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) =>
    new Date(`${iso}T12:00:00-05:00`).toLocaleDateString('es-PE', { timeZone: 'America/Lima', ...opts });
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const startLabel = slug => { const u = startOf(slug); return u ? esc(dateText(u.date)) : 'Por anunciar'; };
  const statusPill = slug => startOf(slug)
    ? '<span class="status status-open">Inscripciones abiertas</span>'
    : '<span class="status status-soon">Inscripciones próximamente</span>';

  /* Portada: tarjeta del próximo inicio con cuenta regresiva (o aviso si aún no hay grupos) */
  function renderNextStart() {
    const box = $('#next-start');
    if (!box) return;
    const dated = UPCOMING.filter(u => u.date && findCourse(u.slug)).sort((a, b) => a.date.localeCompare(b.date));
    if (!dated.length) {
      box.innerHTML = `
        <span class="next-start-eyebrow"><i class="fa-regular fa-calendar" aria-hidden="true"></i> Próximos inicios</span>
        <h2 class="next-start-title">Estamos armando los nuevos grupos</h2>
        <p class="next-start-text">Déjanos tu WhatsApp y te avisamos apenas abra tu curso, con fechas y horarios.</p>
        <ul class="next-start-list">${COURSES.slice(0, 4).map(c => `<li><i class="${esc(c.icon)}" aria-hidden="true"></i> ${esc(c.name)}</li>`).join('')}</ul>
        <div class="next-start-actions">
          <a class="btn btn-primary" href="${waHref('Hola, quiero que me avisen cuando abran los próximos grupos de EMC Academy.')}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Avísame</a>
          <a class="btn btn-ghost" href="${R}proximos-inicios.html">Ver calendario</a>
        </div>`;
      return;
    }
    const first = dated[0];
    const c = findCourse(first.slug);
    const others = dated.slice(1, 3).map(u => ({ u, c: findCourse(u.slug) }));
    box.innerHTML = `
      ${c.image ? `<img class="next-start-img" src="${esc(c.imageCard || c.image)}" alt="" width="640" height="360" decoding="async">` : ''}
      <div class="next-start-body">
        <span class="next-start-eyebrow"><i class="fa-regular fa-calendar" aria-hidden="true"></i> Próximo inicio</span>
        <h2 class="next-start-title"><a href="${R}${courseUrl(c.slug)}">${esc(c.name)}</a></h2>
        <p class="next-start-date"><strong>${esc(cap(dateText(first.date, { weekday: 'long', day: 'numeric', month: 'long' })))}</strong>${first.schedule ? ` · ${esc(first.schedule)}` : ''}</p>
        <div class="countdown" data-countdown="${esc(first.date)}" aria-live="off"></div>
        <div class="next-start-actions">
          <a class="btn btn-primary" href="${enrollHref(c)}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Separa tu vacante</a>
          <a class="btn btn-ghost" href="${R}${courseUrl(c.slug)}">Ver programa</a>
        </div>
        ${others.length ? `<ul class="next-start-more">${others.map(o => `<li><a href="${R}${courseUrl(o.c.slug)}"><span>${esc(o.c.name)}</span><strong>${esc(dateText(o.u.date, { day: 'numeric', month: 'short' }))}</strong></a></li>`).join('')}</ul>` : ''}
      </div>`;
    startCountdowns();
  }

  function startCountdowns() {
    const els = document.querySelectorAll('[data-countdown]');
    if (!els.length) return;
    const tick = () => els.forEach(el => {
      const ms = new Date(`${el.dataset.countdown}T00:00:00-05:00`).getTime() - Date.now();
      if (ms <= 0) { el.innerHTML = '<span class="countdown-today">¡Empieza hoy!</span>'; return; }
      const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
      el.innerHTML = [[d, d === 1 ? 'día' : 'días'], [h, 'horas'], [m, 'min']]
        .map(([n, l]) => `<span><strong>${String(n).padStart(2, '0')}</strong><small>${l}</small></span>`).join('');
      el.setAttribute('aria-label', `Faltan ${d} días, ${h} horas y ${m} minutos`);
    });
    tick();
    setInterval(tick, 30000);
  }

  /* ---------- Componentes ---------- */
  function courseCard(c) {
    const level = c.level ? `<span class="level-pill">Nivel ${c.level}</span>` : '';
    return `
      <article class="course-card area-${c.area}">
        <div class="course-visual${c.image ? ' has-image' : ''}">
          ${c.image
            // Tarjeta: versión de 640 px; la de 1200 px solo en pantallas de alta densidad que la necesiten.
            ? `<img src="${esc(c.imageCard || c.image)}"${c.imageCard && c.imageCard !== c.image ? ` srcset="${esc(c.imageCard)} 640w, ${esc(c.image)} 1200w" sizes="(max-width: 640px) 100vw, 400px"` : ''} alt="${esc(c.imageAlt || c.name)}" loading="lazy" decoding="async" width="1200" height="675">`
            : `<i class="${esc(c.icon)}" aria-hidden="true"></i>`}
          ${level}
        </div>
        <div class="course-body">
          <span class="badge">${esc(c.tag)}</span>
          <h3><a href="${R}${courseUrl(c.slug)}">${esc(c.name)}</a></h3>
          ${c.tool ? `<p class="course-tool"><i class="fa-solid fa-toolbox" aria-hidden="true"></i> ${esc(c.tool)}</p>` : ''}
          <p class="course-summary">${esc(c.summary)}</p>
          <ul class="course-meta">
            <li><i class="fa-regular fa-clock" aria-hidden="true"></i> ${durationText(c)}</li>
            <li><i class="fa-solid fa-video" aria-hidden="true"></i> Online en vivo</li>
            <li><i class="fa-regular fa-calendar" aria-hidden="true"></i> Inicio: ${startLabel(c.slug)}</li>
          </ul>
          <div class="course-footer">
            ${statusPill(c.slug)}
          </div>
          <div class="course-actions">
            <a href="${R}${courseUrl(c.slug)}" class="btn btn-ghost btn-sm">Ver programa</a>
            <a href="${enrollHref(c)}" class="btn btn-primary btn-sm" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Inscribirme</a>
          </div>
        </div>
      </article>`;
  }

  function teacherCard(t) {
    const photo = t.photoUrl
      ? `<img src="${esc(API_ORIGIN + t.photoUrl)}" alt="${esc(t.name)}" width="480" height="480" loading="lazy" decoding="async">`
      : '<i class="fa-solid fa-user" aria-hidden="true"></i>';
    const courses = (t.courseSlugs || []).map(findCourse).filter(Boolean);
    return `
      <article class="teacher-card">
        <div class="teacher-photo">${photo}</div>
        <h3>${esc(t.name)}</h3>
        <p class="teacher-role">${esc(t.title)}</p>
        ${t.bio ? `<p class="teacher-bio">${esc(t.bio)}</p>` : ''}
        ${courses.length ? `<ul class="teacher-courses">${courses.map(c => `<li><a href="${R}${courseUrl(c.slug)}">${esc(c.name)}</a></li>`).join('')}</ul>` : ''}
        ${t.linkedinUrl ? `<a class="teacher-link" href="${esc(t.linkedinUrl)}" target="_blank" rel="noopener"><i class="fa-brands fa-linkedin" aria-hidden="true"></i> LinkedIn</a>` : ''}
      </article>`;
  }

  /* ---------- Docentes (los publica el administrador desde el campus) ---------- */
  const API_ORIGIN = ['localhost', '127.0.0.1'].includes(location.hostname) ? `http://${location.hostname}:3000` : '';
  function loadTeachers() {
    if (location.hostname.endsWith('github.io')) return Promise.resolve(TEACHERS);
    return fetch(`${API_ORIGIN}/teachers`, { credentials: 'omit' })
      .then(r => (r.ok ? r.json() : []))
      .catch(() => []);
  }
  function renderTeachers(list) {
    const homeSection = $('#teachers-section');
    if (homeSection) {
      homeSection.hidden = !list.length;
      fill('#teachers-grid', list.slice(0, 4).map(teacherCard).join(''));
    } else if ($('#teachers-grid')) {
      fill('#teachers-grid', list.length
        ? list.map(teacherCard).join('')
        : '<div class="empty full-row"><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i><p>Muy pronto presentaremos aquí a nuestro equipo docente.</p></div>');
    }
    const box = $('#course-teachers');
    const slug = document.body.dataset.slug || new URLSearchParams(location.search).get('c');
    if (box && slug) {
      const mine = list.filter(t => (t.courseSlugs || []).includes(slug));
      if (mine.length) box.innerHTML = `<div class="course-teachers">${mine.map(t => `
        <div class="course-teacher">
          <div class="teacher-photo sm">${t.photoUrl ? `<img src="${esc(API_ORIGIN + t.photoUrl)}" alt="" width="96" height="96" loading="lazy">` : '<i class="fa-solid fa-user" aria-hidden="true"></i>'}</div>
          <div><strong>${esc(t.name)}</strong><span>${esc(t.title)}</span>${t.bio ? `<p>${esc(t.bio)}</p>` : ''}
            ${t.linkedinUrl ? `<a class="teacher-link" href="${esc(t.linkedinUrl)}" target="_blank" rel="noopener"><i class="fa-brands fa-linkedin" aria-hidden="true"></i> LinkedIn</a>` : ''}</div>
        </div>`).join('')}</div>`;
    }
  }

  function faqList(items) {
    return items.map(f => `
      <details class="faq-item">
        <summary>${esc(f.q)}<i class="fa-solid fa-plus" aria-hidden="true"></i></summary>
        <p>${esc(f.a)}</p>
      </details>`).join('');
  }

  function upcomingRow(c) {
    return `
      <li class="upcoming-row">
        <div class="upcoming-icon area-${c.area}"><i class="${esc(c.icon)}" aria-hidden="true"></i></div>
        <div class="upcoming-info">
          <h3>${esc(c.name)}</h3>
          <p>${esc(c.tag)} · ${durationText(c)}${fmt(c).perWeek ? ` · ${fmt(c).perWeek} por semana` : ''}</p>
        </div>
        <div class="upcoming-date">
          <span>Inicio</span>
          <strong>${startLabel(c.slug)}</strong>
          ${startOf(c.slug) && startOf(c.slug).schedule ? `<small>${esc(startOf(c.slug).schedule)}</small>` : ''}
        </div>
        ${startOf(c.slug)
          ? `<a class="btn btn-primary btn-sm" href="${enrollHref(c)}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Inscribirme</a>`
          : `<a class="btn btn-ghost btn-sm" href="${waHref(`Hola, quiero que me avisen cuando inicie el curso ${c.name}.`)}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Avísame</a>`}
      </li>`;
  }

  // Cursos con fecha primero (la más cercana arriba); luego los que aún no tienen grupo.
  const byStart = list => list.slice().sort((a, b) => {
    const x = startOf(a.slug), y = startOf(b.slug);
    return x && y ? x.date.localeCompare(y.date) : x ? -1 : y ? 1 : 0;
  });
  const fill = (sel, html) => { const el = $(sel); if (el) el.innerHTML = html; };

  /* ---------- Búsqueda (home y catálogo) ---------- */
  function bindSearchForm() {
    const form = $('#course-search');
    if (!form) return;
    form.addEventListener('submit', e => {
      e.preventDefault();
      const q = $('#course-search-input').value.trim();
      window.location.href = `${R}programas.html${q ? `?q=${encodeURIComponent(q)}` : ''}`;
    });
  }

  /* ---------- Páginas ---------- */
  const pages = {
    inicio() {
      bindSearchForm();
      fill('#featured-grid', COURSES.filter(c => c.line === 'programas').map(courseCard).join(''));
      fill('#kids-grid', COURSES.filter(c => c.line === 'kids').map(courseCard).join(''));
      fill('#upcoming-list', byStart(COURSES).slice(0, 4).map(upcomingRow).join(''));
      renderNextStart();
      fill('#faq-list', faqList(FAQ));
      document.querySelectorAll('[data-count-courses]').forEach(el => { el.textContent = COURSES.length; });
    },

    programas() {
      const params = new URLSearchParams(location.search);
      const input = $('#catalog-search');
      const chips = document.querySelectorAll('.chip');
      let area = params.get('cat') || 'todos';
      input.value = params.get('q') || '';

      const normalize = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

      function render() {
        const q = normalize(input.value.trim());
        const list = COURSES.filter(c =>
          (area === 'todos' || c.area === area) &&
          (!q || normalize(`${c.name} ${c.tag} ${c.summary} ${c.tool || ''}`).includes(q)));
        fill('#catalog-grid', list.length ? list.map(courseCard).join('') :
          `<div class="empty"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
             <p>No encontramos cursos para tu búsqueda.</p></div>`);
        $('#catalog-count').textContent = `${list.length} ${list.length === 1 ? 'curso' : 'cursos'}`;
        chips.forEach(ch => ch.setAttribute('aria-pressed', String(ch.dataset.area === area)));
      }

      chips.forEach(ch => ch.addEventListener('click', () => { area = ch.dataset.area; render(); }));
      input.addEventListener('input', render);
      $('#catalog-form').addEventListener('submit', e => e.preventDefault());
      render();
    },

    programa() {
      const c = findCourse(document.body.dataset.slug || new URLSearchParams(location.search).get('c'));
      const root = $('#program');
      if (!c) {
        root.innerHTML = `<section class="section light"><div class="container empty">
          <i class="fa-solid fa-circle-question" aria-hidden="true"></i>
          <p>No encontramos este programa.</p>
          <a href="${R}programas.html" class="btn btn-primary">Ver todos los programas</a></div></section>`;
        return;
      }
      // En /cursos/<slug> el servidor ya puso el título para buscadores; aquí solo en la copia estática.
      if (!document.body.dataset.slug) document.title = `${c.name} | EMC Academy`;
      const back = c.line === 'kids'
        ? `<a href="${R}kids-teens.html">Kids & Teens</a>`
        : `<a href="${R}programas.html">Programas</a>`;

      root.innerHTML = `
        <section class="page-hero program-hero area-${c.area}">
          <div class="container">
            <nav class="breadcrumb" aria-label="Ruta"><a href="${R}index.html">Inicio</a><span>/</span>${back}<span>/</span><span>${esc(c.name)}</span></nav>
            <div class="program-hero-inner">
              <div class="program-hero-icon"><i class="${esc(c.icon)}" aria-hidden="true"></i></div>
              <div>
                <span class="eyebrow">${esc(c.tag)}</span>
                <h1>${esc(c.name)}</h1>
                <p class="lead">${esc(c.summary)}</p>
              </div>
            </div>
          </div>
        </section>

        <section class="section light">
          <div class="container program-layout">
            <div class="program-main">
              ${c.image ? `<figure class="program-cover"><img src="${esc(c.image)}" alt="${esc(c.imageAlt || c.name)}" width="1200" height="675"></figure>` : ''}
              ${c.description ? `<div class="info-block"><h2><i class="fa-solid fa-circle-info" aria-hidden="true"></i> Descripción</h2>${esc(c.description).split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('')}</div>` : ''}
              <div class="info-block">
                <h2><i class="fa-solid fa-bullseye" aria-hidden="true"></i> Objetivo</h2>
                <p>${esc(c.objective)}</p>
              </div>
              <div class="info-block">
                <h2><i class="fa-solid fa-users" aria-hidden="true"></i> ¿A quién va dirigido?</h2>
                <p>${esc(c.audience)}</p>
              </div>
              <div class="info-block">
                <h2><i class="fa-solid fa-list-check" aria-hidden="true"></i> Requisitos</h2>
                <ul class="check-list">${c.requirements.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
              </div>
              <div class="info-block">
                <h2><i class="fa-solid fa-book-open" aria-hidden="true"></i> Temario <span class="badge badge-muted">Referencial</span></h2>
                <ol class="syllabus">${c.syllabus.map((m, i) =>
                  `<li><span class="syllabus-n">${String(i + 1).padStart(2, '0')}</span>${esc(m)}</li>`).join('')}</ol>
              </div>
              <div class="info-block">
                <h2><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i> Metodología</h2>
                <p>Clases 100% en vivo por Zoom, prácticas desde la primera sesión y un proyecto final. Todas las clases se graban
                  y quedan disponibles en el Campus Virtual.</p>
              </div>
              <div class="info-block">
                <h2><i class="fa-solid fa-user-tie" aria-hidden="true"></i> Docente</h2>
                <div id="course-teachers"><p>Por confirmar.</p></div>
              </div>
              <div class="info-block">
                <h2><i class="fa-solid fa-circle-question" aria-hidden="true"></i> Preguntas frecuentes</h2>
                <div class="faq">${faqList(FAQ.slice(0, 5))}</div>
              </div>
            </div>

            <aside class="program-aside">
              <div class="enroll-card">
                ${enrollPrice(c)}
                <ul class="enroll-facts">
                  <li><i class="fa-regular fa-calendar" aria-hidden="true"></i><span>Inicio</span><strong>${startLabel(c.slug)}</strong></li>
                  <li><i class="fa-regular fa-clock" aria-hidden="true"></i><span>Duración</span><strong>${fmt(c).duration ? `${fmt(c).totalHours} h · ${fmt(c).duration}` : `${fmt(c).totalHours} h`}</strong></li>
                  <li><i class="fa-solid fa-layer-group" aria-hidden="true"></i><span>Clases</span><strong>${classesText(c)}</strong></li>
                  <li><i class="fa-solid fa-repeat" aria-hidden="true"></i><span>Frecuencia</span><strong>${frequencyText(c)}</strong></li>
                  <li><i class="fa-solid fa-video" aria-hidden="true"></i><span>Modalidad</span><strong>${F.modality}</strong></li>
                  <li><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i><span>Grabaciones</span><strong>Todas las clases</strong></li>
                </ul>
                <a href="${enrollHref(c)}" class="btn btn-primary btn-block" target="_blank" rel="noopener">
                  <i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Inscribirme por WhatsApp
                </a>
                <a href="${R}campus/login.html" class="btn btn-ghost btn-block">Crear mi cuenta del Campus</a>
                <p class="enroll-small">Escríbenos y nuestro equipo te matricula. Tus clases, grabaciones y materiales estarán en tu cuenta del Campus Virtual.${c.line === 'kids' ? ' Los menores usan una cuenta vinculada a su apoderado.' : ''}</p>
              </div>
            </aside>
          </div>
        </section>`;
    },

    kids() {
      fill('#kids-grid', COURSES.filter(c => c.line === 'kids').map(courseCard).join(''));
      fill('#faq-list', faqList(FAQ.filter((_, i) => [0, 1, 4, 5].includes(i))));
    },

    inicios() {
      fill('#upcoming-list', byStart(COURSES).map(upcomingRow).join(''));
    },

    docentes() {},

    nosotros() {},

    contacto() {
      $('#ci-wa').href = `https://wa.me/${CONFIG.whatsapp}`;
      $('#ci-wa-label').textContent = CONFIG.whatsappLabel;
      $('#ci-mail').href = `mailto:${CONFIG.email}`;
      $('#ci-mail-label').textContent = CONFIG.email;
      $('#ci-loc').textContent = CONFIG.location;
      const select = $('#cf-course');
      select.insertAdjacentHTML('beforeend', COURSES.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join(''));
      const minor = $('#cf-minor');
      const guardian = $('#guardian-fields');
      minor.addEventListener('change', () => {
        guardian.hidden = !minor.checked;
        guardian.querySelectorAll('input').forEach(i => { i.required = minor.checked; });
      });
      $('#contact-form').addEventListener('submit', e => {
        e.preventDefault();
        const f = e.target;
        if (!f.reportValidity()) return;
        const d = Object.fromEntries(new FormData(f));
        let msg = `Hola, soy ${d.nombres} ${d.apellidos}.\nCorreo: ${d.email}\nCelular: ${d.celular}\nCurso de interés: ${d.curso}`;
        if (minor.checked) msg += `\nApoderado: ${d.apoderado} (${d.apoderado_celular})`;
        if (d.mensaje) msg += `\nMensaje: ${d.mensaje}`;
        window.open(waHref(msg), '_blank', 'noopener');
        $('#contact-ok').hidden = false;
        f.reset();
        guardian.hidden = true;
      });
    }
  };

  if (pages[page]) pages[page]();
  if ($('#teachers-grid') || $('#course-teachers')) loadTeachers().then(renderTeachers);
});
