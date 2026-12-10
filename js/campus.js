// En local los correos no salen: el enlace se ve en la consola de la API.
const DEV_MAIL_HINT = (typeof IS_LOCAL !== 'undefined' && IS_LOCAL)
  ? '<br><small>Entorno de desarrollo: el enlace aparece en la consola de la API.</small>'
  : '<br><small>Revisa también la carpeta de spam o promociones.</small>';

/* =========================================================
   EMC Academy — Campus Virtual (login, verificación, panel)
   Los permisos los decide la API; aquí solo se muestra lo que devuelve.
========================================================= */
(function () {
  const page = document.body.dataset.page;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const params = new URLSearchParams(location.search);

  const ROLE_LABEL = { ADMIN: 'Administrador', TEACHER: 'Docente', STUDENT: 'Alumno', GUARDIAN: 'Apoderado', CONTENT_EDITOR: 'Editor de contenido' };
  const STATUS_LABEL = {
    PENDING_VERIFICATION: ['Correo sin verificar', 'warning'],
    PENDING_APPROVAL: ['Pendiente de aprobación', 'warning'],
    ACTIVE: ['Activa', 'success'],
    SUSPENDED: ['Suspendida', 'danger'],
    REJECTED: ['Rechazada', 'danger']
  };
  const fmtDate = iso => new Date(iso).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
  const pill = ([label, type]) => `<span class="status-pill st-${type}">${label}</span>`;
  const ENROLL_STATUS = {
    PENDING_GUARDIAN: ['Espera autorización del apoderado', 'warning'],
    REQUESTED: ['En revisión', 'warning'],
    APPROVED: ['Aprobada', 'success'],
    REJECTED: ['Rechazada', 'danger'],
    CANCELLED: ['Anulada', 'muted']
  };
  const LINK_STATUS = {
    PENDING_GUARDIAN: ['Espera autorización del apoderado', 'warning'],
    PENDING_ADMIN: ['En revisión por administración', 'warning'],
    APPROVED: ['Vinculado', 'success'],
    REVOKED: ['Anulado', 'danger']
  };
  const GROUP_STATUS = {
    PLANNED: ['Planificado', 'info'],
    ENROLLING: ['Inscripciones abiertas', 'success'],
    IN_PROGRESS: ['En curso', 'info'],
    FINISHED: ['Terminado', 'muted'],
    CANCELLED: ['Cancelado', 'danger']
  };
  const PAY_METHOD = { YAPE: 'Yape', PLIN: 'Plin', TRANSFER: 'Transferencia', CASH: 'Efectivo', OTHER: 'Otro' };
  const COURSE_STATUS = { DRAFT: ['Borrador', 'warning'], PUBLISHED: ['Publicado', 'success'], ARCHIVED: ['Archivado', 'muted'] };
  const PRE_STATUS = { PENDING: ['Esperando cuenta', 'info'], CLAIMED: ['Reclamada: verificar', 'warning'], LINKED: ['Vinculada', 'success'], CANCELLED: ['Anulada', 'muted'] };
  const CONSENT_TEXT = 'Declaro ser padre, madre o tutor legal del menor y autorizo a EMC Academy a registrarlo y a tratar sus datos personales con fines académicos. <span class="muted">(Texto provisional.)</span>';
  /** Convierte "450" o "450.50" a céntimos; vacío → undefined. */
  const toCents = v => { const n = Number(String(v || '').replace(',', '.')); return v && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined; };
  const isMinorDate = iso => { if (!iso) return false; const d = new Date(`${iso}T00:00:00`); d.setFullYear(d.getFullYear() + 18); return new Date() < d; };

  const PROVIDER_LABEL = { google: 'Google', microsoft: 'Microsoft', GOOGLE: 'Google', MICROSOFT: 'Microsoft' };
  /** Mensajes para los códigos que devuelve el ingreso con Google/Microsoft. */
  const OIDC_ERRORS = {
    EMAIL_IN_USE: 'Ya existe una cuenta con ese correo. Ingresa con tu correo y contraseña, y luego vincula {p} desde tu panel.',
    IDENTITY_IN_USE: 'Esa cuenta de {p} ya está vinculada a otro usuario.',
    ALREADY_LINKED: 'Tu cuenta ya tiene {p} vinculado.',
    LINK_REQUIRES_SESSION: 'Tu sesión venció. Ingresa de nuevo y vuelve a intentar la vinculación.',
    CANCELLED: 'Cancelaste el ingreso con {p}.',
    PROVIDER_DISABLED: 'El ingreso con {p} aún no está disponible.',
    FLOW_EXPIRED: 'El proceso tardó demasiado. Inténtalo de nuevo.',
    INVALID_FLOW: 'No se pudo completar el ingreso. Inténtalo de nuevo.',
    TOKEN_EXCHANGE_FAILED: 'No se pudo verificar tu cuenta de {p}. Inténtalo de nuevo.',
    INVALID_TOKEN: 'No se pudo verificar tu cuenta de {p}. Inténtalo de nuevo.',
    PROVIDER_ERROR: '{p} devolvió un error. Inténtalo de nuevo.',
    UNEXPECTED: 'Ocurrió un error inesperado. Inténtalo de nuevo.'
  };
  const oidcMessage = (code, provider) =>
    (OIDC_ERRORS[code] || OIDC_ERRORS.UNEXPECTED).replace('{p}', PROVIDER_LABEL[provider] || 'el proveedor');
  const oidcUrl = (provider, mode) => `${API_BASE}/auth/oidc/${provider}${mode === 'link' ? '?mode=link' : ''}`;

  function showMsg(el, type, html) {
    const icon = { success: 'fa-circle-check', warning: 'fa-triangle-exclamation', danger: 'fa-circle-xmark', info: 'fa-circle-info' }[type];
    el.className = `alert alert-${type}`;
    el.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i><p>${html}</p>`;
    el.hidden = false;
    el.focus && el.focus();
  }

  function setBusy(form, busy) {
    form.querySelectorAll('button, input, select').forEach(el => { el.disabled = busy; });
  }

  /* ───────────── Login y registro ───────────── */
  function initLogin() {
    const msg = $('#auth-msg');

    const course = typeof COURSES !== 'undefined' && COURSES.find(c => c.slug === params.get('inscribir'));
    if (course) {
      const box = $('#enroll-context');
      box.hidden = false;
      box.innerHTML = `<i class="fa-solid fa-circle-info" aria-hidden="true"></i><p>Para inscribirte en <strong>${esc(course.name)}</strong>, crea tu cuenta (o ingresa) y escríbenos por WhatsApp: el equipo académico te matricula.</p>`;
    }

    // Si ya hay sesión, ir directo al panel.
    api('/auth/me').then(() => { location.href = 'panel.html'; }).catch(() => {});

    const tabs = document.querySelectorAll('[role="tab"]');
    tabs.forEach(tab => tab.addEventListener('click', () => {
      tabs.forEach(t => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        $(`#${t.getAttribute('aria-controls')}`).hidden = !on;
      });
      msg.hidden = true;
    }));

    if (params.get('error')) showMsg(msg, 'danger', esc(oidcMessage(params.get('error'), params.get('provider'))));

    // Botones de Google/Microsoft: solo se activan los proveedores configurados en la API.
    const ssoButtons = document.querySelectorAll('[data-provider]');
    let enabled = {};
    api('/auth/providers').then(r => { enabled = r || {}; }).catch(() => {}).finally(() => {
      ssoButtons.forEach(b => b.addEventListener('click', () => {
        const p = b.dataset.provider;
        if (!API_BASE) return showMsg(msg, 'info', 'El Campus Virtual estará disponible próximamente.');
        if (!enabled[p]) return showMsg(msg, 'info', esc(oidcMessage('PROVIDER_DISABLED', p)));
        location.href = oidcUrl(p, 'login');
      }));
    });

    $('#login-form').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target;
      if (!f.reportValidity()) return;
      setBusy(f, true);
      try {
        await api('/auth/login', { method: 'POST', body: { login: f.login.value.trim(), password: f.password.value } });
        location.href = 'panel.html';
      } catch (err) {
        showMsg(msg, 'danger', esc(err.message));
        setBusy(f, false);
      }
    });

    $('#register-form').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target;
      if (!f.reportValidity()) return;
      setBusy(f, true);
      try {
        const r = await api('/auth/register', {
          method: 'POST',
          body: { fullName: f.fullName.value.trim(), email: f.email.value.trim(), password: f.password.value }
        });
        f.reset();
        showMsg(msg, 'success', `${esc(r.message)}${DEV_MAIL_HINT}`);
      } catch (err) {
        showMsg(msg, 'danger', esc(err.message));
      } finally {
        setBusy(f, false);
      }
    });

    $('#forgot-link').addEventListener('click', async e => {
      e.preventDefault();
      const email = prompt('Escribe el correo de tu cuenta:');
      if (!email) return;
      try {
        const r = await api('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } });
        showMsg(msg, 'info', `${esc(r.message)}${DEV_MAIL_HINT}`);
      } catch (err) {
        showMsg(msg, 'danger', esc(err.message));
      }
    });
  }

  /* ───────────── Verificación de correo ───────────── */
  async function initVerify() {
    const msg = $('#verify-msg');
    const token = params.get('token');
    if (!token) return showMsg(msg, 'danger', 'El enlace no es válido.');
    try {
      const r = await api('/auth/verify-email', { method: 'POST', body: { token } });
      showMsg(msg, 'success', esc(r.message));
    } catch (err) {
      showMsg(msg, 'danger', esc(err.message));
    }
  }

  /* ───────────── Restablecer contraseña ───────────── */
  function initReset() {
    const msg = $('#reset-msg');
    $('#reset-form').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target;
      if (!f.reportValidity()) return;
      if (f.password.value !== f.password2.value) return showMsg(msg, 'danger', 'Las contraseñas no coinciden.');
      setBusy(f, true);
      try {
        const r = await api('/auth/reset-password', { method: 'POST', body: { token: params.get('token') || '', password: f.password.value } });
        f.hidden = true;
        showMsg(msg, 'success', esc(r.message));
      } catch (err) {
        showMsg(msg, 'danger', esc(err.message));
        setBusy(f, false);
      }
    });
  }

  /* ───────────── Panel ───────────── */
  const root = () => $('#panel-root');

  async function initPanel() {
    let me;
    try {
      me = await api('/auth/me');
    } catch (err) {
      if (err.status === 401) { location.href = 'login.html'; return; }
      root().innerHTML = `<div class="alert alert-danger"><i class="fa-solid fa-circle-xmark"></i><p>${esc(err.message)}</p></div>`;
      return;
    }

    const [statusLabel, statusType] = STATUS_LABEL[me.status] || [me.status, 'info'];
    const roles = me.roles.length ? me.roles.map(r => `<span class="badge">${ROLE_LABEL[r] || r}</span>`).join(' ') : '<span class="badge badge-muted">Sin rol asignado</span>';

    root().innerHTML = `
      <div class="panel-head">
        <div>
          <span class="eyebrow">Campus Virtual</span>
          <h1>Hola, ${esc(me.fullName.split(' ')[0])}</h1>
          <p class="muted">${esc(me.email || '')}</p>
          <div class="panel-tags">${roles} <span class="status-pill st-${statusType}">${statusLabel}</span></div>
        </div>
        <button class="btn btn-ghost btn-sm" id="logout"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> Cerrar sesión</button>
      </div>
      <div id="panel-body"></div>`;

    $('#logout').addEventListener('click', async () => {
      await api('/auth/logout', { method: 'POST' }).catch(() => {});
      location.href = 'login.html';
    });

    const body = $('#panel-body');

    // Avisos que llegan tras volver de Google/Microsoft.
    const notice = document.createElement('div');
    notice.className = 'alert';
    notice.hidden = true;
    body.before(notice);
    if (params.get('error')) showMsg(notice, 'danger', esc(oidcMessage(params.get('error'), params.get('provider'))));
    else if (params.get('linked')) showMsg(notice, 'success', `Listo: ahora también puedes ingresar con ${PROVIDER_LABEL[params.get('linked')] || 'esa cuenta'}.`);
    else if (params.get('welcome')) showMsg(notice, 'success', 'Tu cuenta fue creada. Completa tu solicitud para que un administrador la apruebe.');
    if ([...params.keys()].length) history.replaceState(null, '', location.pathname);

    if (me.status !== 'ACTIVE') renderLoginMethods(body);
    if (me.status === 'PENDING_APPROVAL') return renderPending(body);
    if (me.status !== 'ACTIVE') {
      body.innerHTML = `<div class="alert alert-danger"><i class="fa-solid fa-lock"></i><p>Tu cuenta está ${statusLabel.toLowerCase()}. Escríbenos por WhatsApp si necesitas ayuda.</p></div>`;
      return;
    }

    // Cuenta activa: consola con menú lateral.
    renderConsole(me, notice);
  }

  /* ───────────── Consola: menú lateral + vista a pantalla completa ─────────────
     Cada vista reutiliza los bloques existentes ({ html, init }). La vista activa va en el hash (#grupos),
     así funcionan "atrás"/"adelante" y se puede compartir el enlace. */
  function consoleSections(me) {
    const sections = [];
    const has = r => me.roles.includes(r);
    if (has('ADMIN')) {
      sections.push({
        title: 'Administración',
        views: [
          { id: 'resumen', icon: 'fa-gauge-high', label: 'Resumen', blocks: () => [summaryBlock()] },
          { id: 'cuentas', icon: 'fa-user-check', label: 'Solicitudes de cuenta', badge: s => s.pendingAccounts, blocks: () => [adminRequestsBlock()] },
          { id: 'vinculos', icon: 'fa-people-roof', label: 'Apoderados', badge: s => s.pendingLinks, blocks: () => [guardianLinksBlock()] },
          { id: 'prematriculas', icon: 'fa-user-clock', label: 'Prematrículas', badge: s => s.claimedPreEnrollments, blocks: () => [preEnrollmentsBlock()] },
          { id: 'grupos', icon: 'fa-layer-group', label: 'Grupos y pagos', badge: s => s.overdueCount, badgeType: 'danger', blocks: () => [enrollmentRequestsBlock(), groupsBlock()] },
          { id: 'cursos', icon: 'fa-book', label: 'Cursos del portal', blocks: () => [coursesBlock(true)] },
          { id: 'docentes-portal', icon: 'fa-chalkboard-user', label: 'Docentes del portal', blocks: () => [portalTeachersBlock()] },
          { id: 'usuarios', icon: 'fa-users', label: 'Usuarios y roles', blocks: () => [usersBlock()] },
          { id: 'reclamaciones', icon: 'fa-book-open-reader', label: 'Libro de Reclamaciones', badge: s => s.pendingComplaints, badgeType: 'danger', blocks: () => [complaintsBlock()] }
        ]
      });
    }
    // Editor de contenido: solo la ficha pública de los cursos (no puede eliminarlos).
    if (has('CONTENT_EDITOR') && !has('ADMIN')) {
      sections.push({ title: 'Contenido', views: [
        { id: 'cursos', icon: 'fa-book', label: 'Cursos del portal', blocks: () => [coursesBlock(false)] },
        { id: 'docentes-portal', icon: 'fa-chalkboard-user', label: 'Docentes del portal', blocks: () => [portalTeachersBlock()] }
      ] });
    }
    if (has('TEACHER')) {
      sections.push({ title: 'Docente', views: [
        { id: 'calendario-docente', icon: 'fa-calendar-days', label: 'Mi calendario', blocks: () => [teacherCalendarBlock()] },
        { id: 'mis-grupos', icon: 'fa-chalkboard-user', label: 'Mis grupos', blocks: () => [teacherBlock()] }
      ] });
    }
    // La matrícula la hace SOLO el administrador (grupo → "Matricular alumno", o prematrícula).
    if (has('STUDENT')) {
      sections.push({
        title: 'Alumno',
        views: [
          { id: 'mi-calendario', icon: 'fa-calendar-days', label: 'Mi calendario y asistencia', blocks: () => [studentCalendarBlock()] },
          { id: 'mis-cursos', icon: 'fa-book-open', label: 'Mis cursos', blocks: () => [claimBlock(), studentBlock()] },
          { id: 'mi-apoderado', icon: 'fa-people-roof', label: 'Mi apoderado', blocks: () => [myGuardiansBlock()] }
        ]
      });
    }
    if (has('GUARDIAN')) {
      sections.push({
        title: 'Apoderado',
        views: [
          { id: 'mis-hijos', icon: 'fa-children', label: 'Mis hijos', blocks: () => [childrenBlock()] },
          { id: 'calendario-hijos', icon: 'fa-calendar-days', label: 'Calendario y asistencia', blocks: () => [childCalendarBlock()] },
          { id: 'registrar-hijo', icon: 'fa-user-plus', label: 'Registrar a mi hijo/a', blocks: () => [createChildBlock()] }
        ]
      });
    }
    sections.push({ title: 'Cuenta', views: [{ id: 'mi-cuenta', icon: 'fa-key', label: 'Mi cuenta', blocks: () => [accountBlock(me)] }] });
    return sections;
  }

  function renderConsole(me, notice) {
    document.body.classList.add('console-mode');
    const sections = consoleSections(me);
    const views = sections.flatMap(s => s.views);
    const isAdmin = me.roles.includes('ADMIN');
    const roles = me.roles.map(r => ROLE_LABEL[r] || r).join(' · ');

    root().innerHTML = `
      <div class="console">
        <aside class="console-nav" id="console-nav" aria-label="Menú del campus">
          <div class="console-user">
            <span class="console-avatar" aria-hidden="true">${esc((me.fullName.trim()[0] || '?').toUpperCase())}</span>
            <div><strong>${esc(me.fullName)}</strong><span class="muted">${esc(roles)}</span></div>
          </div>
          <nav>${sections.map(s => `
            <p class="console-section">${esc(s.title)}</p>
            <ul>${s.views.map(v => `<li><a href="#${v.id}" data-view="${v.id}"><i class="fa-solid ${v.icon}" aria-hidden="true"></i><span>${esc(v.label)}</span><span class="nav-badge" data-badge="${v.id}" hidden></span></a></li>`).join('')}</ul>`).join('')}
          </nav>
          <button class="console-logout" id="logout"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> Cerrar sesión</button>
        </aside>
        <div class="console-scrim" id="console-scrim" hidden></div>
        <main class="console-main">
          <div class="console-top">
            <button class="console-toggle" id="console-toggle" aria-controls="console-nav" aria-expanded="false" aria-label="Abrir menú"><i class="fa-solid fa-bars"></i></button>
            <div><span class="eyebrow">Campus Virtual</span><h1 id="view-title"></h1></div>
          </div>
          <div id="console-notice"></div>
          <div id="view"></div>
        </main>
      </div>`;

    if (!notice.hidden) $('#console-notice').appendChild(notice);
    $('#logout').addEventListener('click', async () => {
      await api('/auth/logout', { method: 'POST' }).catch(() => {});
      location.href = 'login.html';
    });

    // Menú en celular.
    const nav = $('#console-nav'), scrim = $('#console-scrim'), toggle = $('#console-toggle');
    const setMenu = open => { nav.classList.toggle('open', open); scrim.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); };
    toggle.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
    scrim.addEventListener('click', () => setMenu(false));

    const refreshBadges = async () => {
      if (!isAdmin) return;
      const s = await api('/admin/summary').catch(() => null);
      if (!s) return;
      views.forEach(v => {
        const el = $(`[data-badge="${v.id}"]`);
        const n = v.badge ? v.badge(s) : 0;
        el.hidden = !n;
        el.textContent = n || '';
        el.className = `nav-badge${v.badgeType === 'danger' ? ' nav-badge-danger' : ''}`;
      });
    };
    consoleRefresh = refreshBadges;

    const show = () => {
      const id = location.hash.slice(1);
      const view = views.find(v => v.id === id) || views[0];
      document.querySelectorAll('[data-view]').forEach(a => {
        const on = a.dataset.view === view.id;
        a.classList.toggle('active', on);
        if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      $('#view-title').textContent = view.label;
      document.title = `${view.label} | Campus Virtual EMC Academy`;
      const blocks = view.blocks();
      $('#view').innerHTML = blocks.map(b => b.html).join('');
      blocks.forEach(b => b.init && b.init());
      setMenu(false);
      window.scrollTo(0, 0);
      refreshBadges();
    };
    window.addEventListener('hashchange', show);
    show();
  }

  /** Se reemplaza al abrir la consola: actualiza los contadores del menú tras una acción. */
  let consoleRefresh = () => {};

  /* ----- Mi cuenta (datos + formas de ingreso) ----- */
  function accountBlock(me) {
    const [statusLabel, statusType] = STATUS_LABEL[me.status] || [me.status, 'info'];
    return {
      html: `<section class="panel-card"><h2><i class="fa-solid fa-id-card" aria-hidden="true"></i> Mis datos</h2>
        <ul class="method-list">
          <li class="method-row"><span><strong>Nombre</strong></span><span>${esc(me.fullName)}</span></li>
          <li class="method-row"><span><strong>Correo</strong></span><span>${esc(me.email || '—')}</span></li>
          <li class="method-row"><span><strong>Roles</strong></span><span>${me.roles.map(r => `<span class="badge">${ROLE_LABEL[r] || r}</span>`).join(' ')}</span></li>
          <li class="method-row"><span><strong>Estado</strong></span><span class="status-pill st-${statusType}">${statusLabel}</span></li>
        </ul></section>
        <div id="account-methods"></div>`,
      init() { renderLoginMethods($('#account-methods'), true); }
    };
  }

  /* ----- Admin: Resumen ----- */
  function summaryBlock() {
    return {
      html: '<div id="summary-box"><p class="muted">Cargando…</p></div>',
      async init() {
        const box = $('#summary-box');
        try {
          const s = await api('/admin/summary');
          const card = (n, label, icon, href, type = '') => `
            <a class="stat-card ${type && n ? 'stat-' + type : ''}" href="#${href}">
              <i class="fa-solid ${icon}" aria-hidden="true"></i><strong>${n}</strong><span>${label}</span></a>`;
          const todo = [
            s.pendingAccounts && `<li><a href="#cuentas"><strong>${s.pendingAccounts}</strong> solicitud${s.pendingAccounts === 1 ? '' : 'es'} de cuenta por aprobar</a></li>`,
            s.pendingLinks && `<li><a href="#vinculos"><strong>${s.pendingLinks}</strong> vínculo${s.pendingLinks === 1 ? '' : 's'} de apoderado por aprobar</a></li>`,
            s.claimedPreEnrollments && `<li><a href="#prematriculas"><strong>${s.claimedPreEnrollments}</strong> prematrícula${s.claimedPreEnrollments === 1 ? '' : 's'} reclamada${s.claimedPreEnrollments === 1 ? '' : 's'} por verificar</a></li>`,
            s.legacyRequests && `<li><a href="#grupos"><strong>${s.legacyRequests}</strong> solicitud${s.legacyRequests === 1 ? '' : 'es'} de matrícula anterior${s.legacyRequests === 1 ? '' : 'es'} por cerrar</a></li>`,
            s.overdueCount && `<li><a href="#grupos"><strong>${s.overdueCount}</strong> alumno${s.overdueCount === 1 ? '' : 's'} con pago vencido (acceso bloqueado)</a></li>`
          ].filter(Boolean);
          box.innerHTML = `
            <div class="stat-grid">
              ${card(s.pendingAccounts + s.pendingLinks + s.claimedPreEnrollments, 'Pendientes por revisar', 'fa-inbox', 'cuentas', 'warning')}
              ${card(s.overdueCount, 'Pagos vencidos', 'fa-circle-exclamation', 'grupos', 'danger')}
              ${card(s.unpaidCount, 'Pagos pendientes', 'fa-hourglass-half', 'grupos', 'warning')}
              ${card(s.activeEnrollments, 'Matrículas vigentes', 'fa-user-graduate', 'grupos')}
              ${card(s.openGroups, 'Grupos con inscripciones abiertas', 'fa-door-open', 'grupos')}
              ${card(s.inProgressGroups, 'Grupos en curso', 'fa-person-chalkboard', 'grupos')}
            </div>
            <section class="panel-card"><h2><i class="fa-solid fa-list-check" aria-hidden="true"></i> Por hacer</h2>
              ${todo.length ? `<ul class="todo-list">${todo.join('')}</ul>` : '<p class="muted">Todo al día. 🎉</p>'}</section>
            <section class="panel-card"><h2><i class="fa-solid fa-money-bill-wave" aria-hidden="true"></i> Pagos pendientes</h2>
              ${s.unpaid.length ? `<div class="table-wrap"><table class="table">
                <thead><tr><th>Alumno</th><th>Curso / grupo</th><th>Monto</th><th>Plazo</th><th></th></tr></thead>
                <tbody>${s.unpaid.map(u => `<tr>
                  <td>${esc(u.student)}</td>
                  <td>${esc(u.course)}<br><span class="muted">${esc(u.group.code)}</span></td>
                  <td>${soles(u.amountCents)}</td>
                  <td>${u.overdue ? pill(['Vencido · acceso bloqueado', 'danger']) : pill([`Hasta ${new Date(u.dueDate).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })}`, 'warning'])}</td>
                  <td class="actions"><a class="btn btn-ghost btn-xs" href="#grupos" data-goto-group="${u.group.id}">Ver grupo</a></td>
                </tr>`).join('')}</tbody></table></div>
                ${s.unpaidCount > s.unpaid.length ? `<p class="muted small">Se muestran ${s.unpaid.length} de ${s.unpaidCount}.</p>` : ''}`
                : '<p class="muted">No hay pagos pendientes.</p>'}</section>`;
          box.querySelectorAll('[data-goto-group]').forEach(a => a.addEventListener('click', () => { pendingGroupOpen = a.dataset.gotoGroup; }));
        } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
      }
    };
  }

  /** Grupo a abrir automáticamente al entrar a "Grupos y pagos" desde el Resumen. */
  let pendingGroupOpen = null;

  /* ----- Alumno: Mis cursos ----- */
  const ACCESS_MSG = {
    PAYMENT_OVERDUE: 'Acceso bloqueado: el plazo de pago venció. Envía tu comprobante por WhatsApp para reactivarlo.',
    MANUAL_BLOCK: 'Acceso bloqueado por administración. Escríbenos por WhatsApp.',
    GUARDIAN_NOT_APPROVED: 'Falta la autorización de tu apoderado.',
    GROUP_FINISHED: 'El curso terminó. Puedes revisar las grabaciones y materiales.',
    ACCESS_EXPIRED: 'El acceso a las grabaciones de este curso ya venció.',
    ENROLLMENT_NOT_APPROVED: 'Tu matrícula aún no está aprobada.',
    ACCOUNT_NOT_ACTIVE: 'Tu cuenta no está activa.'
  };
  const fmtDay = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
  const soles = cents => `S/ ${(cents / 100).toFixed(2).replace(/\.00$/, '')}`;

  function studentBlock() {
    return {
      html: `<section class="panel-card"><h2><i class="fa-solid fa-book-open" aria-hidden="true"></i> Mis cursos</h2><div id="my-courses"><p class="muted">Cargando…</p></div></section>`,
      async init() {
        const box = $('#my-courses');
        try {
          const list = await api('/me/courses');
          if (!list.length) { box.innerHTML = `<div class="empty-state"><p>Aún no tienes cursos matriculados. Para inscribirte, escríbenos por WhatsApp: el equipo académico te matricula. <a href="../programas.html">Ver catálogo</a>.</p></div>`; return; }
          box.innerHTML = `<div class="course-list">${list.map(c => {
            const pay = c.payment.paid
              ? '<span class="status-pill st-success">Pagado</span>'
              : c.access.live === 'PAYMENT_OVERDUE' || c.access.content === 'PAYMENT_OVERDUE'
                ? '<span class="status-pill st-danger">Pago vencido</span>'
                : `<span class="status-pill st-warning">Pago pendiente · hasta ${new Date(c.payment.dueDate).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })}</span>`;
            const blocked = c.access.live !== 'OK' && c.access.live !== 'GROUP_FINISHED' ? c.access.live : (c.access.content !== 'OK' ? c.access.content : null);
            return `<article class="my-course">
              <div class="my-course-head">
                <div><h3>${esc(c.course.name)}</h3><p class="muted">Grupo ${esc(c.group.code)}</p></div>
                ${pay}
              </div>
              <ul class="my-course-meta">
                <li><i class="fa-regular fa-calendar" aria-hidden="true"></i> ${fmtDay(c.group.startDate)} – ${fmtDay(c.group.endDate)}</li>
                ${c.group.schedule ? `<li><i class="fa-regular fa-clock" aria-hidden="true"></i> ${esc(c.group.schedule)}</li>` : ''}
                ${c.group.teachers.length ? `<li><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i> ${c.group.teachers.map(esc).join(', ')}</li>` : ''}
                ${!c.payment.paid ? `<li><i class="fa-solid fa-tag" aria-hidden="true"></i> ${soles(c.payment.amountCents - c.payment.paidCents)} por pagar</li>` : ''}
              </ul>
              ${blocked && ACCESS_MSG[blocked] ? `<div class="alert alert-${blocked === 'GROUP_FINISHED' ? 'info' : 'warning'}"><i class="fa-solid fa-circle-info"></i><p>${ACCESS_MSG[blocked]}</p></div>` : ''}
              ${temario(c.course.modules)}
              ${c.zoomUrl ?`<a class="btn btn-primary btn-sm" href="${esc(c.zoomUrl)}" target="_blank" rel="noopener"><i class="fa-solid fa-video" aria-hidden="true"></i> Entrar a la clase (Zoom)</a>` : ''}
            </article>`;
          }).join('')}</div>`;
        } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
      }
    };
  }

  /* ----- Docente: Mis grupos ----- */
  function teacherBlock() {
    return {
      html: `<section class="panel-card"><h2><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i> Mis grupos</h2><div id="my-groups"><p class="muted">Cargando…</p></div></section>`,
      async init() {
        const box = $('#my-groups');
        try {
          const list = await api('/me/groups');
          if (!list.length) { box.innerHTML = '<div class="empty-state"><p>Aún no tienes grupos asignados.</p></div>'; return; }
          box.innerHTML = `<div class="course-list">${list.map(g => `
            <article class="my-course">
              <div class="my-course-head">
                <div><h3>${esc(g.course.name)}</h3><p class="muted">Grupo ${esc(g.code)}</p></div>
                <span class="status-pill st-info">${g.students.length} alumno${g.students.length === 1 ? '' : 's'}</span>
              </div>
              <ul class="my-course-meta">
                <li><i class="fa-regular fa-calendar" aria-hidden="true"></i> ${fmtDay(g.startDate)} – ${fmtDay(g.endDate)}</li>
                ${g.schedule ? `<li><i class="fa-regular fa-clock" aria-hidden="true"></i> ${esc(g.schedule)}</li>` : ''}
              </ul>
              ${g.students.length ? `<details class="students-list"><summary>Ver alumnos</summary><ul>${g.students.map(s => `<li>${esc(s.fullName)} <span class="muted">${esc(s.email || '')}</span></li>`).join('')}</ul></details>` : ''}
              ${g.zoomUrl ? `<a class="btn btn-primary btn-sm" href="${esc(g.zoomUrl)}" target="_blank" rel="noopener"><i class="fa-solid fa-video" aria-hidden="true"></i> Abrir Zoom</a>` : ''}
            </article>`).join('')}</div>`;
        } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
      }
    };
  }

  /* ----- Administrador: Cursos y grupos ----- */
  function groupsBlock() {
    return {
      html: `
        <section class="panel-card">
          <div class="panel-card-head">
            <h2><i class="fa-solid fa-layer-group" aria-hidden="true"></i> Cursos y grupos</h2>
            <button class="btn btn-primary btn-sm" id="new-group-btn"><i class="fa-solid fa-plus"></i> Nuevo grupo</button>
          </div>
          <form id="group-form" class="form-grid group-form" hidden novalidate>
            <div class="field"><label for="g-course">Curso</label><select id="g-course" name="courseSlug" required></select></div>
            <div class="field"><label for="g-start">Fecha de inicio</label><input id="g-start" name="startDate" type="date" required></div>
            <div class="field"><label for="g-end">Fecha de fin <span class="muted">(opcional: inicio + 8 semanas)</span></label><input id="g-end" name="endDate" type="date"></div>
            <div class="field"><label for="g-cap">Cupo</label><input id="g-cap" name="capacity" type="number" min="1" max="200" value="20"></div>
            <div class="field full"><label for="g-sched">Horario</label><input id="g-sched" name="schedule" maxlength="200" placeholder="Ej.: Martes y jueves de 7:00 a 9:00 p. m."></div>
            <div class="field full"><label for="g-zoom">Enlace de Zoom <span class="muted">(opcional)</span></label><input id="g-zoom" name="zoomUrl" type="url" placeholder="https://zoom.us/j/..."></div>
            <div class="full"><button class="btn btn-primary" type="submit">Crear grupo</button> <button class="btn btn-ghost" type="button" id="cancel-group">Cancelar</button></div>
            <div class="alert full" id="group-msg" hidden></div>
          </form>
          <div id="groups-box"><p class="muted">Cargando…</p></div>
          <div id="group-detail"></div>
        </section>`,
      init() {
        const form = $('#group-form');
        $('#new-group-btn').addEventListener('click', async () => {
          form.hidden = !form.hidden;
          if (!form.hidden && !form.courseSlug.options.length) {
            const courses = await api('/admin/courses').catch(() => []);
            form.courseSlug.innerHTML = courses.map(c => `<option value="${esc(c.slug)}">${esc(c.name)}${c.level ? ` (nivel ${c.level})` : ''}</option>`).join('');
          }
        });
        $('#cancel-group').addEventListener('click', () => { form.hidden = true; });
        form.addEventListener('submit', async e => {
          e.preventDefault();
          if (!form.reportValidity()) return;
          const body = { courseSlug: form.courseSlug.value, startDate: form.startDate.value, capacity: Number(form.capacity.value) || 20 };
          if (form.endDate.value) body.endDate = form.endDate.value;
          if (form.schedule.value.trim()) body.schedule = form.schedule.value.trim();
          if (form.zoomUrl.value.trim()) body.zoomUrl = form.zoomUrl.value.trim();
          setBusy(form, true);
          try {
            const g = await api('/admin/groups', { method: 'POST', body });
            form.reset(); form.hidden = true;
            await loadGroups();
            openGroup(g.id);
          } catch (err) { showMsg($('#group-msg'), 'danger', esc(err.message)); }
          finally { setBusy(form, false); }
        });
        loadGroups().then(() => { if (pendingGroupOpen) { openGroup(pendingGroupOpen); pendingGroupOpen = null; } });
      }
    };
  }

  async function loadGroups() {
    const box = $('#groups-box');
    if (!box) return;
    try {
      const list = await api('/admin/groups');
      if (!list.length) { box.innerHTML = '<p class="muted">Aún no hay grupos. Crea uno con <strong>Nuevo grupo</strong> para asignar docentes y alumnos.</p>'; return; }
      box.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th>Curso</th><th>Grupo</th><th>Fechas</th><th>Estado</th><th>Docentes</th><th>Alumnos</th><th></th></tr></thead>
        <tbody>${list.map(g => `<tr>
          <td><strong>${esc(g.course.name)}</strong>${g.schedule ? `<br><span class="muted">${esc(g.schedule)}</span>` : ''}</td>
          <td class="muted">${esc(g.code)}</td>
          <td class="muted">${fmtDay(g.startDate)} – ${fmtDay(g.endDate)}</td>
          <td>${pill(GROUP_STATUS[g.status] || [g.status, 'info'])}</td>
          <td>${g.teachers.length ? g.teachers.map(t => esc(t.fullName)).join(', ') : '<span class="muted">Sin docente</span>'}</td>
          <td>${g.students} / ${g.capacity}${g.pendingRequests ? `<br><span class="status-pill st-warning">${g.pendingRequests} por revisar</span>` : ''}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-open-group="${g.id}">Gestionar</button></td>
        </tr>`).join('')}</tbody></table></div>`;
      box.querySelectorAll('[data-open-group]').forEach(b => b.addEventListener('click', () => openGroup(b.dataset.openGroup)));
    } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  let groupTab = 'alumnos';

  async function openGroup(id) {
    const box = $('#group-detail');
    box.innerHTML = '<p class="muted">Cargando grupo…</p>';
    try {
      const [g, teachers, students] = await Promise.all([
        api(`/admin/groups/${id}`),
        api('/admin/users?role=TEACHER&status=ACTIVE'),
        api('/admin/users?role=STUDENT&status=ACTIVE')
      ]);
      const assignedT = new Set(g.teachers.map(t => t.id));
      const enrolledS = new Set(g.students.map(s => s.id));
      const tOptions = teachers.filter(u => !assignedT.has(u.id));
      const sOptions = students.filter(u => !enrolledS.has(u.id));
      const opt = u => `<option value="${u.id}">${esc(u.fullName)} — ${esc(u.email || u.username || '')}</option>`;

      box.innerHTML = `
        <div class="group-detail">
          <div class="panel-card-head">
            <h3>${esc(g.course.name)} · <span class="muted">${esc(g.code)}</span></h3>
            <button class="btn btn-ghost btn-xs" id="close-group">Cerrar</button>
          </div>
          <p class="muted">${pill(GROUP_STATUS[g.status] || [g.status, 'info'])} ${fmtDay(g.startDate)} – ${fmtDay(g.endDate)}${g.schedule ? ' · ' + esc(g.schedule) : ''} · Pago hasta ${new Date(g.paymentDueDate).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })}${g.zoomUrl ? ` · <a href="${esc(g.zoomUrl)}" target="_blank" rel="noopener">Zoom</a>` : ''}</p>
          ${g.pendingRequests ? `<p class="small"><span class="status-pill st-warning">${g.pendingRequests} solicitud${g.pendingRequests === 1 ? '' : 'es'} de matrícula por revisar</span> (ver "Solicitudes de matrícula")</p>` : ''}

          <div class="gtabs" role="tablist" aria-label="Secciones del grupo">
            <button role="tab" data-gtab="alumnos"><i class="fa-solid fa-user-graduate" aria-hidden="true"></i> Alumnos y pagos</button>
            <button role="tab" data-gtab="clases"><i class="fa-regular fa-calendar" aria-hidden="true"></i> Clases</button>
            <button role="tab" data-gtab="asistencia"><i class="fa-solid fa-clipboard-check" aria-hidden="true"></i> Asistencia</button>
            <button role="tab" data-gtab="editar"><i class="fa-solid fa-pen" aria-hidden="true"></i> Editar grupo</button>
          </div>

          <div class="gpane" data-gpane="editar" hidden>
            <form id="ge-form" class="form-grid" novalidate>
              <div class="field"><label for="ge-start">Inicio</label><input id="ge-start" name="startDate" type="date" value="${g.startDate}" required></div>
              <div class="field"><label for="ge-end">Fin</label><input id="ge-end" name="endDate" type="date" value="${g.endDate}" required></div>
              <div class="field"><label for="ge-cap">Cupo</label><input id="ge-cap" name="capacity" type="number" min="1" max="200" value="${g.capacity}" required></div>
              <div class="field"><label for="ge-status">Estado</label><select id="ge-status" name="status">${Object.entries(GROUP_STATUS).map(([v, [l]]) => `<option value="${v}" ${v === g.status ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
              <div class="field full"><label for="ge-sched">Horario</label><input id="ge-sched" name="schedule" maxlength="200" value="${esc(g.schedule || '')}"></div>
              <div class="field full"><label for="ge-zoom">Enlace de Zoom</label><input id="ge-zoom" name="zoomUrl" type="url" value="${esc(g.zoomUrl || '')}" placeholder="https://zoom.us/j/..."></div>
              <p class="full muted small">Solo reciben solicitudes los grupos con <strong>Inscripciones abiertas</strong>. Al pasar a Cancelado o Terminado se cierran las solicitudes y prematrículas en curso.</p>
              <div class="full"><button class="btn btn-primary btn-sm" type="submit">Guardar cambios</button>
                <button class="btn btn-ghost btn-sm btn-danger-ghost" type="button" id="ge-delete"><i class="fa-solid fa-trash" aria-hidden="true"></i> Eliminar grupo</button></div>
            </form>
          </div>

          <div class="gpane" data-gpane="clases" hidden><div id="gs-box"><p class="muted">Cargando clases…</p></div></div>
          <div class="gpane" data-gpane="asistencia" hidden><div id="ga-box"><p class="muted">Cargando asistencia…</p></div></div>

          <div class="gpane" data-gpane="alumnos" hidden>
          <h4><i class="fa-solid fa-chalkboard-user"></i> Docentes</h4>
          <ul class="chip-list">${g.teachers.map(t => `<li>${esc(t.fullName)} <button class="link-btn" data-rm-teacher="${t.id}" aria-label="Quitar ${esc(t.fullName)}">✕</button></li>`).join('') || '<li class="muted">Sin docentes asignados</li>'}</ul>
          <div class="assign-row">
            <select id="t-select" aria-label="Docente">${tOptions.length ? tOptions.map(opt).join('') : '<option value="">No hay más docentes activos</option>'}</select>
            <button class="btn btn-primary btn-xs" id="t-add" ${tOptions.length ? '' : 'disabled'}>Asignar docente</button>
          </div>

          <h4><i class="fa-solid fa-user-graduate"></i> Alumnos matriculados (${g.students.length}/${g.capacity})</h4>
          ${g.students.length ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>Nombre</th><th>Correo</th><th>Pago</th><th></th></tr></thead>
            <tbody>${g.students.map(s => `<tr><td>${esc(s.fullName)}</td><td class="muted">${esc(s.email || s.username || '')}</td>
              <td>${s.paid
                ? `<span class="status-pill st-success">Pago realizado</span>${s.lastPayment ? `<br><span class="muted small">${PAY_METHOD[s.lastPayment.method] || s.lastPayment.method} · ${fmtDay(s.lastPayment.paidOn)}${s.lastPayment.operationNumber ? ' · Op. ' + esc(s.lastPayment.operationNumber) : ''}</span>` : ''}
                   <br><button class="link-btn pay-link" data-pay-void="${s.enrollmentId}" data-name="${esc(s.fullName)}">Marcar pendiente</button>`
                : `<span class="status-pill st-warning">Pendiente de pago · ${soles(s.priceCents - s.paidCents)}</span>
                   <br><button class="btn btn-primary btn-xs pay-btn" data-pay="${s.enrollmentId}" data-name="${esc(s.fullName)}" data-amount="${s.priceCents - s.paidCents}">Marcar pagado</button>`}</td>
              <td class="actions"><button class="btn btn-ghost btn-xs" data-rm-student="${s.id}">Quitar</button></td></tr>`).join('')}</tbody></table></div>
            <form id="pay-form" class="form-grid group-form" hidden novalidate>
              <p class="full" id="pay-title"></p>
              <div class="field"><label for="pay-method">Método</label><select id="pay-method" name="method" required>${Object.entries(PAY_METHOD).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
              <div class="field"><label for="pay-date">Fecha del pago</label><input id="pay-date" name="paidOn" type="date" required></div>
              <div class="field"><label for="pay-op">N° de operación <span class="muted">(opcional)</span></label><input id="pay-op" name="operationNumber" maxlength="60"></div>
              <div class="field"><label for="pay-notes">Nota <span class="muted">(opcional)</span></label><input id="pay-notes" name="notes" maxlength="500"></div>
              <div class="full"><button class="btn btn-primary btn-sm" type="submit">Confirmar pago realizado</button> <button class="btn btn-ghost btn-sm" type="button" id="pay-cancel">Cancelar</button></div>
            </form>`
            : '<p class="muted">Aún no hay alumnos matriculados.</p>'}
          <div class="assign-row">
            <select id="s-select" aria-label="Alumno">${sOptions.length ? sOptions.map(opt).join('') : '<option value="">No hay más alumnos activos</option>'}</select>
            <button class="btn btn-primary btn-xs" id="s-add" ${sOptions.length ? '' : 'disabled'}>Matricular alumno</button>
          </div>
          <p class="muted small">Solo aparecen usuarios <strong>activos</strong> con el rol correspondiente. Aprueba primero su solicitud de cuenta.</p>

          <h4><i class="fa-solid fa-user-clock"></i> Prematrículas de este grupo (${g.preEnrollments.length})</h4>
          ${g.preEnrollments.length ? `<ul class="chip-list">${g.preEnrollments.map(p => `<li>${esc(p.fullName)} <span class="muted">${esc(p.email)}</span> ${pill(PRE_STATUS[p.status])}</li>`).join('')}</ul>` : '<p class="muted">Sin prematrículas. Regístralas en el bloque "Prematrículas".</p>'}
          </div>
          <div class="alert" id="gd-msg" hidden></div>
        </div>`;

      // Pestañas del grupo (se recuerda la última al recargar el detalle).
      const tabs = box.querySelectorAll('[data-gtab]');
      const showTab = name => {
        groupTab = name;
        tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.gtab === name)));
        box.querySelectorAll('[data-gpane]').forEach(p => { p.hidden = p.dataset.gpane !== name; });
        if (name === 'clases' || name === 'asistencia') loadGroupSessions(id, g, name);
      };
      tabs.forEach(t => t.addEventListener('click', () => showTab(t.dataset.gtab)));
      showTab(groupTab);

      const act = async (fn) => { try { await fn(); consoleRefresh(); await loadGroups(); await openGroup(id); } catch (err) { showMsg($('#gd-msg'), 'danger', esc(err.message)); } };
      $('#close-group').addEventListener('click', () => { box.innerHTML = ''; });
      $('#ge-form').addEventListener('submit', e => {
        e.preventDefault();
        const f = e.target;
        if (!f.reportValidity()) return;
        if (f.status.value !== g.status && ['CANCELLED', 'FINISHED'].includes(f.status.value) &&
          !confirm('Al cancelar o terminar el grupo se rechazan las solicitudes y prematrículas en curso. ¿Continuar?')) return;
        act(() => api(`/admin/groups/${id}`, {
          method: 'PATCH',
          body: {
            startDate: f.startDate.value, endDate: f.endDate.value, capacity: Number(f.capacity.value),
            status: f.status.value, schedule: f.schedule.value.trim(), zoomUrl: f.zoomUrl.value.trim()
          }
        }));
      });
      $('#ge-delete').addEventListener('click', async () => {
        try {
          const impact = await api(`/admin/groups/${id}/deletion-impact`);
          const done = await confirmDanger({
            title: `Eliminar el grupo ${g.code}`,
            what: `el grupo <strong>${esc(g.code)}</strong> de ${esc(g.course.name)}`,
            impact,
            expect: g.code,
            expectLabel: 'el código del grupo',
            run: body => api(`/admin/groups/${id}/delete`, { method: 'POST', body })
          });
          if (!done) return;
          box.innerHTML = '';
          loadGroups();
        } catch (err) { showMsg($('#gd-msg'), 'danger', esc(err.message)); }
      });
      $('#t-add').addEventListener('click', () => act(() => api(`/admin/groups/${id}/teachers`, { method: 'POST', body: { userId: $('#t-select').value } })));
      $('#s-add').addEventListener('click', () => act(() => api(`/admin/groups/${id}/students`, { method: 'POST', body: { userId: $('#s-select').value } })));
      box.querySelectorAll('[data-rm-teacher]').forEach(b => b.addEventListener('click', () => act(() => api(`/admin/groups/${id}/teachers/${b.dataset.rmTeacher}`, { method: 'DELETE' }))));
      // Pago realizado / pendiente (pago único por el saldo completo).
      const payForm = $('#pay-form');
      if (payForm) {
        let payId = null;
        box.querySelectorAll('[data-pay]').forEach(b => b.addEventListener('click', () => {
          payId = b.dataset.pay;
          $('#pay-title').innerHTML = `Registrar pago de <strong>${esc(b.dataset.name)}</strong>: <strong>${soles(Number(b.dataset.amount))}</strong>`;
          payForm.reset();
          payForm.paidOn.value = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
          payForm.paidOn.max = payForm.paidOn.value;
          payForm.hidden = false;
          payForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }));
        $('#pay-cancel').addEventListener('click', () => { payForm.hidden = true; });
        payForm.addEventListener('submit', e => {
          e.preventDefault();
          if (!payForm.reportValidity() || !payId) return;
          const body = { method: payForm.method.value, paidOn: payForm.paidOn.value };
          if (payForm.operationNumber.value.trim()) body.operationNumber = payForm.operationNumber.value.trim();
          if (payForm.notes.value.trim()) body.notes = payForm.notes.value.trim();
          act(() => api(`/admin/enrollments/${payId}/payment`, { method: 'POST', body }));
        });
        box.querySelectorAll('[data-pay-void]').forEach(b => b.addEventListener('click', () => {
          const reason = prompt(`¿Volver a "pendiente de pago" a ${b.dataset.name}? Escribe el motivo:`);
          if (!reason || reason.trim().length < 3) return;
          act(() => api(`/admin/enrollments/${b.dataset.payVoid}/payment/void`, { method: 'POST', body: { reason: reason.trim() } }));
        }));
      }
      box.querySelectorAll('[data-rm-student]').forEach(b => b.addEventListener('click', () => {
        if (confirm('¿Quitar a este alumno del grupo? Perderá el acceso al curso.')) act(() => api(`/admin/groups/${id}/students/${b.dataset.rmStudent}`, { method: 'DELETE' }));
      }));
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  /* ----- Ventana de advertencia para eliminar (grupo o curso) -----
     Muestra lo que se pierde, exige escribir el código/nombre y un motivo.
     Resuelve true si se eliminó; false si se canceló. */
  function confirmDanger({ title, what, impact, expect, expectLabel, run, note }) {
    return new Promise(resolve => {
      const prevFocus = document.activeElement;
      const wrap = document.createElement('div');
      wrap.className = 'modal-backdrop';
      const lines = [];
      if (impact.groups > 1) lines.push(`<li><strong>${impact.groups}</strong> grupos</li>`);
      if (impact.students) lines.push(`<li><strong>${impact.students}</strong> alumno${impact.students === 1 ? '' : 's'} matriculado${impact.students === 1 ? '' : 's'} <strong>perderá${impact.students === 1 ? '' : 'n'} el acceso</strong> al curso</li>`);
      if (impact.paid) lines.push(`<li><strong>${impact.paid}</strong> con pago registrado (el pago queda en el historial, no se devuelve automáticamente)</li>`);
      wrap.innerHTML = `
        <div class="modal danger-modal" role="alertdialog" aria-modal="true" aria-labelledby="dz-title" aria-describedby="dz-desc">
          <div class="danger-head"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><h3 id="dz-title">${esc(title)}</h3></div>
          <div id="dz-desc">
            <p>Vas a eliminar ${what}. Dejará de verse en el campus.</p>${note ? `<p class="small"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> ${note}</p>` : ''}
            ${lines.length ? `<div class="alert alert-danger"><i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i><div><p><strong>Esto afectará a:</strong></p><ul class="impact-list">${lines.join('')}</ul></div></div>`
              : '<p class="muted">No tiene alumnos matriculados.</p>'}
            <p class="muted small">Las matrículas, pagos y la auditoría se conservan en la base de datos, pero no se puede deshacer desde el panel.</p>
          </div>
          <form class="danger-form" novalidate>
            <div class="field"><label for="dz-confirm">Para confirmar, escribe ${esc(expectLabel)}: <strong class="nowrap">${esc(expect)}</strong></label>
              <input id="dz-confirm" name="confirm" autocomplete="off" required></div>
            <div class="field"><label for="dz-reason">Motivo</label><input id="dz-reason" name="reason" minlength="3" maxlength="500" required placeholder="Ej.: grupo creado por error"></div>
            <div class="alert" id="dz-msg" hidden></div>
            <div class="danger-actions">
              <button type="button" class="btn btn-ghost btn-sm" data-dz-cancel>Cancelar</button>
              <button type="submit" class="btn btn-danger btn-sm" disabled><i class="fa-solid fa-trash" aria-hidden="true"></i> Sí, eliminar</button>
            </div>
          </form>
        </div>`;
      document.body.appendChild(wrap);
      const f = wrap.querySelector('form');
      const submit = f.querySelector('[type="submit"]');
      const close = ok => { wrap.remove(); document.removeEventListener('keydown', onKey); prevFocus && prevFocus.focus && prevFocus.focus(); resolve(ok); };
      const onKey = e => { if (e.key === 'Escape') close(false); };
      const matches = () => f.confirm.value.trim().toLowerCase() === String(expect).trim().toLowerCase() && f.reason.value.trim().length >= 3;
      f.addEventListener('input', () => { submit.disabled = !matches(); });
      wrap.querySelector('[data-dz-cancel]').addEventListener('click', () => close(false));
      wrap.addEventListener('click', e => { if (e.target === wrap) close(false); });
      document.addEventListener('keydown', onKey);
      f.addEventListener('submit', async e => {
        e.preventDefault();
        if (!matches()) return;
        setBusy(f, true);
        try { await run({ confirm: f.confirm.value.trim(), reason: f.reason.value.trim() }); close(true); }
        catch (err) { showMsg(wrap.querySelector('#dz-msg'), 'danger', esc(err.message)); setBusy(f, false); submit.disabled = !matches(); }
      });
      f.confirm.focus();
    });
  }

  /* ═════════════ Clases, calendario y asistencia ═════════════ */
  const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const ATT = {
    PRESENT: ['Asistió', 'success', '✓'],
    ABSENT: ['Falta', 'danger', '✗'],
    JUSTIFIED: ['Justificada', 'info', 'J'],
    PENDING: ['Por marcar', 'muted', '·'],
    NOT_ENROLLED: ['Antes de su matrícula', 'muted', '–'],
    CANCELLED: ['Clase cancelada', 'muted', '—']
  };
  const SESSION_STATUS = { SCHEDULED: ['Programada', 'info'], RESCHEDULED: ['Reprogramada', 'warning'], DONE: ['Dictada', 'success'], CANCELLED: ['Cancelada', 'muted'] };
  const fmtTime = hhmm => { const [h, m] = hhmm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'p. m.' : 'a. m.'}`; };
  const dayLabel = iso => { const t = new Date(`${iso}T12:00:00`).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1); };
  const dayShort = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('es-PE', { weekday: 'short', day: '2-digit', month: 'short' });
  const pctTone = v => v == null ? 'muted' : v >= 85 ? 'success' : v >= 70 ? 'warning' : 'danger';
  const pctPill = (v, suffix = 'asistencia') => pill([v == null ? 'Sin clases dictadas' : `${v}% ${suffix}`, pctTone(v)]);
  /** Hoy en Lima (AAAA-MM-DD). */
  const limaToday = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);

  /**
   * Calendario mensual reutilizable.
   * events: [{ id, date: 'AAAA-MM-DD', startTime, title, sub, tone }] · onSelect(event)
   * En pantallas angostas se muestra como agenda (lista) del mes.
   */
  function calendarWidget(container, events, { onSelect, focusDate } = {}) {
    const start = focusDate || limaToday();
    let y = Number(start.slice(0, 4)), m = Number(start.slice(5, 7)) - 1;
    const byDate = {};
    events.forEach(e => { (byDate[e.date] = byDate[e.date] || []).push(e); });
    Object.values(byDate).forEach(list => list.sort((a, b) => a.startTime.localeCompare(b.startTime)));
    const today = limaToday();

    const render = () => {
      const first = new Date(Date.UTC(y, m, 1));
      const offset = (first.getUTCDay() + 6) % 7; // lunes = 0
      const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      const title = first.toLocaleDateString('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      const cells = [];
      for (let i = 0; i < offset; i++) cells.push('<div class="cal-cell cal-empty"></div>');
      const monthEvents = [];
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const list = byDate[iso] || [];
        monthEvents.push(...list);
        cells.push(`<div class="cal-cell${iso === today ? ' cal-today' : ''}"><span class="cal-day">${d}</span>
          ${list.map(e => `<button class="cal-chip tone-${e.tone}" data-ev="${e.id}" title="${esc(e.title)} · ${fmtTime(e.startTime)}">
            <span class="cal-time">${fmtTime(e.startTime)}</span> ${esc(e.title)}</button>`).join('')}</div>`);
      }
      container.innerHTML = `
        <div class="cal">
          <div class="cal-head">
            <button class="btn btn-ghost btn-xs" data-cal="prev" aria-label="Mes anterior"><i class="fa-solid fa-chevron-left"></i></button>
            <h3>${esc(title.charAt(0).toUpperCase() + title.slice(1))}</h3>
            <button class="btn btn-ghost btn-xs" data-cal="next" aria-label="Mes siguiente"><i class="fa-solid fa-chevron-right"></i></button>
            <button class="btn btn-ghost btn-xs" data-cal="today">Hoy</button>
          </div>
          <div class="cal-grid">${WEEKDAYS.map(w => `<div class="cal-wd">${w}</div>`).join('')}${cells.join('')}</div>
          <ul class="cal-agenda">${monthEvents.length ? monthEvents.map(e => `<li><button class="cal-chip tone-${e.tone}" data-ev="${e.id}">
              <strong>${dayShort(e.date)} · ${fmtTime(e.startTime)}</strong> ${esc(e.title)}${e.sub ? ` <span class="muted">${esc(e.sub)}</span>` : ''}</button></li>`).join('')
            : '<li class="muted">Sin clases este mes.</li>'}</ul>
        </div>`;
      container.querySelector('[data-cal="prev"]').addEventListener('click', () => { m--; if (m < 0) { m = 11; y--; } render(); });
      container.querySelector('[data-cal="next"]').addEventListener('click', () => { m++; if (m > 11) { m = 0; y++; } render(); });
      container.querySelector('[data-cal="today"]').addEventListener('click', () => { y = Number(today.slice(0, 4)); m = Number(today.slice(5, 7)) - 1; render(); });
      container.querySelectorAll('[data-ev]').forEach(b => b.addEventListener('click', () => {
        const ev = events.find(e => e.id === b.dataset.ev);
        if (ev && onSelect) onSelect(ev);
      }));
    };
    render();
  }

  /** Primera clase no cancelada que aún no termina (o la última, si ya terminaron todas). */
  const nextSession = list => {
    const now = Date.now();
    const live = list.filter(s => s.status !== 'CANCELLED').sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return live.find(s => new Date(s.endsAt).getTime() > now) || null;
  };
  const windowOpen = s => { const now = Date.now(); return now >= new Date(s.attendanceOpensAt).getTime() && now <= new Date(s.attendanceClosesAt).getTime(); };

  /* ----- Alumno: Mi calendario ----- */
  function studentCalendarBlock() {
    return { html: '<div id="scal"><p class="muted">Cargando…</p></div>', init: loadStudentCalendar };
  }

  async function loadStudentCalendar(selectedId) {
    const box = $('#scal');
    if (!box) return;
    try {
      const [cal, courses] = await Promise.all([api('/me/calendar'), api('/me/courses').catch(() => [])]);
      const zoomOf = new Map(courses.map(c => [c.group.id, c.zoomUrl]));
      const all = cal.courses.flatMap(c => c.sessions.map(s => ({ ...s, course: c.course.name, groupId: c.group.id, zoomUrl: zoomOf.get(c.group.id) || null })));
      if (!cal.courses.length) { box.innerHTML = '<div class="panel-card"><p class="muted">Aún no tienes cursos matriculados.</p></div>'; return; }

      const sessionCard = (s, heading) => {
        const [aLabel, aTone] = ATT[s.attendance] || [s.attendance, 'info'];
        const canMark = s.attendance === 'PENDING' && windowOpen(s);
        const opens = new Date(s.attendanceOpensAt), closes = new Date(s.attendanceClosesAt);
        const hhmm = d => d.toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Lima' });
        return `<section class="panel-card session-card">
          <span class="eyebrow">${heading}</span>
          <h2>${esc(s.course)}${s.index ? ` · Clase ${s.index}` : ''}</h2>
          <p class="session-when"><i class="fa-regular fa-calendar"></i> ${dayLabel(s.date)} · ${fmtTime(s.startTime)} – ${fmtTime(s.endTime)}</p>
          <p>${pill(SESSION_STATUS[s.status])} ${pill([aLabel, aTone])}${s.markedAt ? ` <span class="muted small">marcada a las ${hhmm(new Date(s.markedAt))}</span>` : ''}</p>
          ${s.status !== 'CANCELLED' && s.attendance === 'PENDING' && !canMark ? `<p class="muted small">Podrás marcar tu asistencia de ${hhmm(opens)} a ${hhmm(closes)}</p>` : ''}
          <div class="session-actions">
            ${canMark ? `<button class="btn btn-primary" data-mark="${s.id}"><i class="fa-solid fa-hand"></i> Marcar mi asistencia</button>` : ''}
            ${s.zoomUrl && s.status !== 'CANCELLED' ? `<a class="btn btn-ghost" href="${esc(s.zoomUrl)}" target="_blank" rel="noopener"><i class="fa-solid fa-video"></i> Entrar a Zoom</a>` : ''}
          </div>
          <div class="alert" data-mark-msg hidden></div>
        </section>`;
      };

      const next = nextSession(all);
      const selected = selectedId && all.find(s => s.id === selectedId);
      box.innerHTML = `
        <div class="stat-grid">${cal.courses.map(c => `
          <div class="stat-card stat-static">
            <i class="fa-solid fa-clipboard-check"></i>
            <strong class="tone-text-${pctTone(c.stats.presentPct)}">${c.stats.presentPct == null ? '—' : c.stats.presentPct + '%'}</strong>
            <span><strong>${esc(c.course.name)}</strong><br>${c.stats.present} asistencia${c.stats.present === 1 ? '' : 's'} · ${c.stats.absent} falta${c.stats.absent === 1 ? '' : 's'}${c.stats.justified ? ` · ${c.stats.justified} justificada${c.stats.justified === 1 ? '' : 's'}` : ''}${c.stats.absentPct != null ? `<br>${c.stats.absentPct}% de faltas` : ''}</span>
          </div>`).join('')}</div>
        <div id="scal-focus">${selected ? sessionCard(selected, 'Clase seleccionada') : next ? sessionCard(next, 'Próxima clase') : ''}</div>
        <section class="panel-card"><div id="scal-grid"></div>
          <p class="muted small">Marca tu asistencia desde 10 minutos antes hasta 10 minutos después del inicio de cada clase. Si no la marcas, cuenta como falta.</p></section>`;

      const focus = selected || next;
      calendarWidget($('#scal-grid'), all.map(s => ({
        id: s.id, date: s.date, startTime: s.startTime, title: s.course, sub: s.index ? `Clase ${s.index}` : 'Cancelada',
        tone: s.status === 'CANCELLED' ? 'muted' : (ATT[s.attendance] || [])[1] === 'muted' ? 'info' : ATT[s.attendance][1]
      })), { focusDate: focus ? focus.date : undefined, onSelect: ev => { loadStudentCalendar(ev.id); } });

      box.querySelectorAll('[data-mark]').forEach(b => b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          await api(`/me/sessions/${b.dataset.mark}/attendance`, { method: 'POST' });
          await loadStudentCalendar(b.dataset.mark);
        } catch (err) {
          const msg = b.closest('.session-card').querySelector('[data-mark-msg]');
          showMsg(msg, 'danger', esc(err.message));
          b.disabled = false;
        }
      }));

      // Refresca cada 30 s mientras la vista esté abierta (abre/cierra la ventana de asistencia sin recargar).
      clearTimeout(loadStudentCalendar.timer);
      loadStudentCalendar.timer = setTimeout(() => { if ($('#scal')) loadStudentCalendar(selectedId); }, 30000);
    } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  /* ----- Docente: Mi calendario ----- */
  function teacherCalendarBlock() {
    return { html: '<div id="tcal"><p class="muted">Cargando…</p></div>', init: loadTeacherCalendar };
  }

  async function loadTeacherCalendar() {
    const box = $('#tcal');
    if (!box) return;
    try {
      const { groups } = await api('/me/teaching-calendar');
      const all = groups.flatMap(g => g.sessions.map(s => ({ ...s, course: g.course, code: g.code, zoomUrl: g.zoomUrl })));
      if (!all.length) { box.innerHTML = '<div class="panel-card"><p class="muted">Aún no hay clases programadas en tus grupos.</p></div>'; return; }
      box.innerHTML = '<div id="tcal-focus"></div><section class="panel-card"><div id="tcal-grid"></div></section>';

      const showDetail = async s => {
        const holder = $('#tcal-focus');
        const c = s.summary;
        holder.innerHTML = `<section class="panel-card session-card">
          <span class="eyebrow">${s === next ? 'Próxima clase' : 'Clase seleccionada'}</span>
          <h2>${esc(s.course)}${s.index ? ` · Clase ${s.index}` : ''} <span class="muted">${esc(s.code)}</span></h2>
          <p class="session-when"><i class="fa-regular fa-calendar"></i> ${dayLabel(s.date)} · ${fmtTime(s.startTime)} – ${fmtTime(s.endTime)}</p>
          <p>${pill(SESSION_STATUS[s.status])} ${s.status !== 'CANCELLED' ? `${pill([`${c.present} asistieron`, 'success'])} ${pill([`${c.absent} faltas`, c.absent ? 'danger' : 'muted'])}${c.pending ? ' ' + pill([`${c.pending} por marcar`, 'muted']) : ''}` : ''}</p>
          <div class="session-actions">
            ${s.zoomUrl && s.status !== 'CANCELLED' ? `<a class="btn btn-primary btn-sm" href="${esc(s.zoomUrl)}" target="_blank" rel="noopener"><i class="fa-solid fa-video"></i> Abrir Zoom</a>` : ''}
            ${s.status !== 'CANCELLED' ? `<button class="btn btn-ghost btn-sm" id="tcal-list">Ver lista de asistencia</button>` : ''}
          </div>
          <div id="tcal-roster"></div></section>`;
        const btn = $('#tcal-list');
        if (btn) btn.addEventListener('click', async () => {
          const r = await api(`/me/teaching-sessions/${s.id}/attendance`).catch(err => ({ error: err.message }));
          $('#tcal-roster').innerHTML = r.error ? `<p class="text-danger">${esc(r.error)}</p>` : r.students.length
            ? `<div class="table-wrap"><table class="table"><thead><tr><th>Alumno</th><th>Esta clase</th><th>% asistencia</th></tr></thead>
               <tbody>${r.students.map(st => `<tr><td>${esc(st.fullName)}</td><td>${pill(ATT[st.status])}</td><td>${pctPill(st.stats.presentPct, '')}</td></tr>`).join('')}</tbody></table></div>`
            : '<p class="muted">Sin alumnos matriculados.</p>';
        });
      };
      const next = nextSession(all);
      calendarWidget($('#tcal-grid'), all.map(s => ({
        id: s.id, date: s.date, startTime: s.startTime, title: s.course, sub: `${s.code}${s.index ? ' · Clase ' + s.index : ''}`,
        tone: s.status === 'CANCELLED' ? 'muted' : 'info'
      })), { focusDate: next ? next.date : undefined, onSelect: ev => showDetail(all.find(s => s.id === ev.id)) });
      if (next) showDetail(next);
    } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  /* ----- Apoderado: calendario y asistencia de sus hijos ----- */
  function childCalendarBlock() {
    return {
      html: `<section class="panel-card"><div class="field"><label for="ccal-child">Hijo/a</label><select id="ccal-child"><option>Cargando…</option></select></div></section>
        <div id="ccal"></div>`,
      async init() {
        const sel = $('#ccal-child');
        const kids = (await api('/me/children').catch(() => [])).filter(k => k.linkStatus === 'APPROVED');
        if (!kids.length) { sel.closest('.panel-card').innerHTML = '<p class="muted">Aún no tienes hijos con vínculo aprobado.</p>'; return; }
        sel.innerHTML = kids.map(k => `<option value="${k.student.id}">${esc(k.student.fullName)}</option>`).join('');
        const load = async () => {
          const box = $('#ccal');
          box.innerHTML = '<p class="muted">Cargando…</p>';
          try {
            const cal = await api(`/me/children/${sel.value}/calendar`);
            if (!cal.courses.length) { box.innerHTML = '<div class="panel-card"><p class="muted">Sin cursos matriculados.</p></div>'; return; }
            const all = cal.courses.flatMap(c => c.sessions.map(s => ({ ...s, course: c.course.name })));
            box.innerHTML = `
              <div class="stat-grid">${cal.courses.map(c => `<div class="stat-card stat-static"><i class="fa-solid fa-clipboard-check"></i>
                <strong class="tone-text-${pctTone(c.stats.presentPct)}">${c.stats.presentPct == null ? '—' : c.stats.presentPct + '%'}</strong>
                <span><strong>${esc(c.course.name)}</strong><br>${c.stats.present} asistencias · ${c.stats.absent} faltas${c.stats.justified ? ` · ${c.stats.justified} justificadas` : ''}</span></div>`).join('')}</div>
              <div id="ccal-focus"></div>
              <section class="panel-card"><div id="ccal-grid"></div></section>`;
            const show = s => {
              $('#ccal-focus').innerHTML = `<section class="panel-card session-card"><h2>${esc(s.course)}${s.index ? ` · Clase ${s.index}` : ''}</h2>
                <p class="session-when"><i class="fa-regular fa-calendar"></i> ${dayLabel(s.date)} · ${fmtTime(s.startTime)} – ${fmtTime(s.endTime)}</p>
                <p>${pill(SESSION_STATUS[s.status])} ${pill(ATT[s.attendance])}</p></section>`;
            };
            const next = nextSession(all);
            calendarWidget($('#ccal-grid'), all.map(s => ({
              id: s.id, date: s.date, startTime: s.startTime, title: s.course, sub: s.index ? `Clase ${s.index}` : '',
              tone: s.status === 'CANCELLED' ? 'muted' : (ATT[s.attendance] || [])[1] === 'muted' ? 'info' : ATT[s.attendance][1]
            })), { focusDate: next ? next.date : undefined, onSelect: ev => show(all.find(s => s.id === ev.id)) });
            if (next) show(next);
          } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
        };
        sel.addEventListener('change', load);
        load();
      }
    };
  }

  /* ----- Admin: clases y asistencia de un grupo (pestañas del detalle) ----- */
  async function loadGroupSessions(id, g, pane) {
    const target = pane === 'clases' ? $('#gs-box') : $('#ga-box');
    if (!target) return;
    let data;
    try { data = await api(`/admin/groups/${id}/sessions`); }
    catch (err) { target.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; return; }
    const run = async fn => {
      try { await fn(); consoleRefresh(); loadGroups(); await loadGroupSessions(id, g, pane); return true; }
      catch (err) { alert(err.message); return false; }
    };
    if (pane === 'clases') renderGroupClasses(target, id, g, data, run);
    else renderGroupAttendance(target, data, run);
  }

  function renderGroupClasses(box, id, g, data, run) {
    const { sessions, students } = data;
    const count = sid => {
      const st = students.map(s => s.statuses[sid]);
      return { present: st.filter(x => x === 'PRESENT').length, absent: st.filter(x => x === 'ABSENT').length };
    };
    const live = sessions.filter(s => s.status !== 'CANCELLED');
    const editor = `
      <form id="gs-form" class="form-grid group-form" hidden novalidate>
        <p class="full" id="gs-form-title"></p>
        <div class="field"><label for="gs-date">Fecha</label><input id="gs-date" name="date" type="date" required></div>
        <div class="field"><label for="gs-time">Hora de inicio</label><input id="gs-time" name="startTime" type="time" required></div>
        <div class="field"><label for="gs-dur">Duración (minutos)</label><input id="gs-dur" name="durationMinutes" type="number" min="30" max="300" value="120" required></div>
        <div class="full"><button class="btn btn-primary btn-sm" type="submit">Guardar</button> <button class="btn btn-ghost btn-sm" type="button" id="gs-cancel">Cancelar</button></div>
      </form>`;

    if (!sessions.length) {
      box.innerHTML = `
        <h4><i class="fa-regular fa-calendar-plus"></i> Programar las clases</h4>
        <p class="muted">Elige los días y la hora. Se generan las clases a partir de la fecha indicada (por defecto, el inicio del grupo).</p>
        <form id="gen-form" class="form-grid group-form" novalidate>
          <fieldset class="field full weekday-pick"><legend>Días de clase</legend>
            ${WEEKDAYS.map((w, i) => `<label><input type="checkbox" name="wd" value="${i + 1}"> ${w}</label>`).join('')}</fieldset>
          <div class="field"><label for="gen-time">Hora de inicio</label><input id="gen-time" name="startTime" type="time" value="19:00" required></div>
          <div class="field"><label for="gen-dur">Duración (minutos)</label><input id="gen-dur" name="durationMinutes" type="number" min="30" max="300" value="120" required></div>
          <div class="field"><label for="gen-count">Cantidad de clases</label><input id="gen-count" name="count" type="number" min="1" max="60" value="16" required></div>
          <div class="field"><label for="gen-from">Desde</label><input id="gen-from" name="fromDate" type="date" value="${g.startDate}" required></div>
          <div class="full"><button class="btn btn-primary" type="submit"><i class="fa-solid fa-wand-magic-sparkles"></i> Generar clases</button></div>
          <div class="alert full" id="gen-msg" hidden></div>
        </form>`;
      const f = $('#gen-form');
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const weekdays = [...f.querySelectorAll('[name="wd"]:checked')].map(c => Number(c.value));
        if (!weekdays.length) return showMsg($('#gen-msg'), 'danger', 'Elige al menos un día de clase.');
        if (!f.reportValidity()) return;
        setBusy(f, true);
        await run(() => api(`/admin/groups/${id}/sessions/generate`, {
          method: 'POST',
          body: { weekdays, startTime: f.startTime.value, durationMinutes: Number(f.durationMinutes.value), count: Number(f.count.value), fromDate: f.fromDate.value }
        }));
        setBusy(f, false);
      });
      return;
    }

    box.innerHTML = `
      <div class="panel-card-head"><h4><i class="fa-regular fa-calendar"></i> ${live.length} clase${live.length === 1 ? '' : 's'} programada${live.length === 1 ? '' : 's'}${live.length ? ` · del ${fmtDay(live[0].date)} al ${fmtDay(live[live.length - 1].date)}` : ''}</h4>
        <button class="btn btn-primary btn-xs" id="gs-add"><i class="fa-solid fa-plus"></i> Agregar clase</button></div>
      ${editor}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>N°</th><th>Fecha</th><th>Horario</th><th>Estado</th><th>Asistencia</th><th></th></tr></thead>
        <tbody>${sessions.map(s => {
          const c = count(s.id);
          const past = Date.now() > new Date(s.attendanceClosesAt).getTime();
          return `<tr class="${s.status === 'CANCELLED' ? 'row-muted' : ''}">
            <td>${s.index || '—'}</td>
            <td>${dayShort(s.date)}</td>
            <td>${fmtTime(s.startTime)} – ${fmtTime(s.endTime)}</td>
            <td>${pill(SESSION_STATUS[s.status])}</td>
            <td>${s.status === 'CANCELLED' ? '' : past ? `<span class="att-mini ok">${c.present} ✓</span> <span class="att-mini bad">${c.absent} ✗</span>` : '<span class="muted small">por dictar</span>'}</td>
            <td class="actions">
              <button class="btn btn-ghost btn-xs" data-gs-edit="${s.id}">Reprogramar</button>
              ${s.status === 'CANCELLED' ? `<button class="btn btn-ghost btn-xs" data-gs-restore="${s.id}">Restaurar</button>` : `<button class="btn btn-ghost btn-xs" data-gs-cancel="${s.id}">Cancelar</button>`}
              <button class="btn btn-ghost btn-xs btn-danger-ghost" data-gs-del="${s.id}" aria-label="Eliminar clase"><i class="fa-solid fa-trash"></i></button>
            </td></tr>`;
        }).join('')}</tbody></table></div>
      <p class="muted small">La fecha de fin del grupo se ajusta sola a la última clase. Una clase con asistencia registrada no se puede eliminar: cancélala.</p>`;

    const f = $('#gs-form');
    let editing = null;
    const openForm = (session) => {
      editing = session ? session.id : null;
      $('#gs-form-title').innerHTML = session ? `Reprogramar <strong>clase ${session.index || ''}</strong> (${dayShort(session.date)})` : '<strong>Agregar una clase</strong>';
      f.date.value = session ? session.date : limaToday();
      f.startTime.value = session ? session.startTime : (live[0] ? live[0].startTime : '19:00');
      f.durationMinutes.value = session ? Math.round((new Date(session.endsAt) - new Date(session.startsAt)) / 60000) : 120;
      f.hidden = false;
      f.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    $('#gs-add').addEventListener('click', () => openForm(null));
    $('#gs-cancel').addEventListener('click', () => { f.hidden = true; });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (!f.reportValidity()) return;
      const body = { date: f.date.value, startTime: f.startTime.value, durationMinutes: Number(f.durationMinutes.value) };
      await run(() => editing ? api(`/admin/sessions/${editing}`, { method: 'PATCH', body }) : api(`/admin/groups/${id}/sessions`, { method: 'POST', body }));
    });
    box.querySelectorAll('[data-gs-edit]').forEach(b => b.addEventListener('click', () => openForm(sessions.find(s => s.id === b.dataset.gsEdit))));
    const withReason = (sid, action, question) => {
      const reason = prompt(question);
      if (!reason || reason.trim().length < 3) return;
      run(() => api(`/admin/sessions/${sid}/${action}`, { method: 'POST', body: { reason: reason.trim() } }));
    };
    box.querySelectorAll('[data-gs-cancel]').forEach(b => b.addEventListener('click', () => withReason(b.dataset.gsCancel, 'cancel', 'Motivo de la cancelación (p. ej. feriado):')));
    box.querySelectorAll('[data-gs-restore]').forEach(b => b.addEventListener('click', () => withReason(b.dataset.gsRestore, 'restore', 'Motivo para restaurar la clase:')));
    box.querySelectorAll('[data-gs-del]').forEach(b => b.addEventListener('click', () => {
      if (confirm('¿Eliminar esta clase del calendario?')) run(() => api(`/admin/sessions/${b.dataset.gsDel}`, { method: 'DELETE' }));
    }));
  }

  function renderGroupAttendance(box, data, run) {
    const { sessions, students } = data;
    if (!sessions.length) { box.innerHTML = '<p class="muted">Primero programa las clases en la pestaña <strong>Clases</strong>.</p>'; return; }
    if (!students.length) { box.innerHTML = '<p class="muted">Aún no hay alumnos matriculados.</p>'; return; }
    const live = sessions.filter(s => s.status !== 'CANCELLED');
    const dictadas = live.filter(s => Date.now() > new Date(s.attendanceClosesAt).getTime()).length;
    const sorted = [...students].sort((a, b) => a.fullName.localeCompare(b.fullName));
    const avg = (() => { const v = students.map(s => s.stats.presentPct).filter(x => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null; })();

    box.innerHTML = `
      <div class="panel-card-head"><h4><i class="fa-solid fa-chart-column"></i> Resumen de asistencia</h4>
        <span class="muted">${dictadas} de ${live.length} clases dictadas · promedio del grupo ${pctPill(avg)}</span></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Alumno</th><th>Asistencias</th><th>Faltas</th><th>Justificadas</th><th>% asistencia</th><th>% faltas</th></tr></thead>
        <tbody>${sorted.map(s => `<tr>
          <td>${esc(s.fullName)}</td><td>${s.stats.present}</td><td>${s.stats.absent}</td><td>${s.stats.justified}</td>
          <td>${pctPill(s.stats.presentPct, '')}</td>
          <td>${s.stats.absentPct == null ? '—' : `<span class="tone-text-${s.stats.absentPct > 30 ? 'danger' : s.stats.absentPct > 15 ? 'warning' : 'success'}">${s.stats.absentPct}%</span>`}</td>
        </tr>`).join('')}</tbody></table></div>

      <h4><i class="fa-solid fa-table-cells"></i> Detalle por clase</h4>
      <p class="muted small">Haz clic en una casilla para corregirla (por ejemplo, justificar una falta). Las justificadas no cuentan como falta.</p>
      <form id="ga-form" class="form-grid group-form" hidden novalidate>
        <p class="full" id="ga-form-title"></p>
        <div class="field"><label for="ga-status">Nuevo estado</label><select id="ga-status" name="status">
          <option value="JUSTIFIED">Justificada</option><option value="PRESENT">Asistió</option><option value="ABSENT">Falta</option></select></div>
        <div class="field"><label for="ga-reason">Motivo</label><input id="ga-reason" name="reason" minlength="3" maxlength="500" required placeholder="Ej.: certificado médico"></div>
        <div class="full"><button class="btn btn-primary btn-sm" type="submit">Guardar</button> <button class="btn btn-ghost btn-sm" type="button" id="ga-cancel">Cancelar</button></div>
      </form>
      <div class="table-wrap"><table class="table att-matrix">
        <thead><tr><th>Alumno</th>${live.map(s => `<th title="${dayShort(s.date)} ${fmtTime(s.startTime)}">${s.index}<br><span class="muted">${s.date.slice(8)}/${s.date.slice(5, 7)}</span></th>`).join('')}</tr></thead>
        <tbody>${sorted.map(st => `<tr><td>${esc(st.fullName)}</td>${live.map(s => {
          const v = st.statuses[s.id];
          const [label, tone, sym] = ATT[v];
          const editable = v !== 'NOT_ENROLLED' && v !== 'CANCELLED';
          return `<td><button class="att-cell tone-${tone}" ${editable ? `data-ga="${s.id}|${st.id}"` : 'disabled'} title="${label}" aria-label="Clase ${s.index}, ${esc(st.fullName)}: ${label}">${sym}</button></td>`;
        }).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="muted small att-legend">${['PRESENT', 'ABSENT', 'JUSTIFIED', 'PENDING', 'NOT_ENROLLED'].map(k => `<span class="att-cell tone-${ATT[k][1]}">${ATT[k][2]}</span> ${ATT[k][0]}`).join(' &nbsp; ')}</p>`;

    const f = $('#ga-form');
    let target = null;
    box.querySelectorAll('[data-ga]').forEach(b => b.addEventListener('click', () => {
      const [sid, uid] = b.dataset.ga.split('|');
      target = { sid, uid };
      const s = sessions.find(x => x.id === sid), st = students.find(x => x.id === uid);
      $('#ga-form-title').innerHTML = `<strong>${esc(st.fullName)}</strong> · Clase ${s.index} (${dayShort(s.date)}) · ahora: ${ATT[st.statuses[sid]][0]}`;
      f.status.value = st.statuses[sid] === 'JUSTIFIED' ? 'ABSENT' : 'JUSTIFIED';
      f.reason.value = '';
      f.hidden = false;
      f.reason.focus();
    }));
    $('#ga-cancel').addEventListener('click', () => { f.hidden = true; });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (!f.reportValidity() || !target) return;
      await run(() => api(`/admin/sessions/${target.sid}/attendance/${target.uid}`, { method: 'POST', body: { status: f.status.value, reason: f.reason.value.trim() } }));
    });
  }

  /* ----- Temario de un curso ----- */
  function temario(modules) {
    if (!modules || !modules.length) return '';
    return `<details class="students-list"><summary>Ver temario (${modules.length} módulos)</summary>
      <ol class="temario">${modules.map(m => `<li>${esc(m.title)}</li>`).join('')}</ol></details>`;
  }

  /* ----- Alumno: prematrículas por confirmar ----- */
  function claimBlock() {
    return {
      html: '<div id="claim-holder"></div>',
      init() { renderClaims($('#claim-holder')); }
    };
  }

  async function renderClaims(holder) {
    if (!holder) return;
    const list = await api('/me/pre-enrollments').catch(() => []);
    if (!list.length) { holder.innerHTML = ''; return; }
    holder.innerHTML = `<section class="panel-card highlight-card">
      <h2><i class="fa-solid fa-envelope-open-text" aria-hidden="true"></i> Tienes una matrícula registrada por EMC Academy</h2>
      <div class="course-list">${list.map(p => `<article class="my-course">
        <div class="my-course-head"><div><h3>${esc(p.course)}</h3><p class="muted">Grupo ${esc(p.group.code)} · a nombre de ${esc(p.fullName)}</p></div>
          ${p.status === 'CLAIMED' ? pill(['Confirmada: en verificación', 'warning']) : ''}</div>
        <ul class="my-course-meta"><li><i class="fa-regular fa-calendar"></i> Inicia ${fmtDay(p.group.startDate)}</li>
          ${p.group.schedule ? `<li><i class="fa-regular fa-clock"></i> ${esc(p.group.schedule)}</li>` : ''}</ul>
        ${p.status === 'PENDING' ? `<button class="btn btn-primary btn-sm" data-claim="${p.id}"><i class="fa-solid fa-check"></i> Sí, es mi matrícula</button>`
          : '<p class="muted small">El administrador verificará tus datos y la matrícula aparecerá en "Mis cursos".</p>'}
      </article>`).join('')}</div></section>`;
    holder.querySelectorAll('[data-claim]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('¿Confirmas que esta matrícula es tuya? El administrador verificará tus datos.')) return;
      try { await api(`/me/pre-enrollments/${b.dataset.claim}/claim`, { method: 'POST' }); location.reload(); }
      catch (err) { alert(err.message); }
    }));
  }

  /* ----- Alumno: mis apoderados ----- */
  function myGuardiansBlock() {
    return {
      html: '<section class="panel-card" id="my-guardians"></section>',
      init() { renderMyGuardians($('#my-guardians')); }
    };
  }

  async function renderMyGuardians(holder) {
    if (!holder) return;
    const list = await api('/me/guardians').catch(() => []);
    holder.innerHTML = `
      <h2><i class="fa-solid fa-people-roof" aria-hidden="true"></i> Mi apoderado</h2>
      ${list.length ? `<ul class="method-list">${list.map(l => `<li class="method-row"><span><strong>${esc(l.guardian.fullName)}</strong>
        <span class="muted">${esc(l.guardian.email || '')}</span></span>${pill(LINK_STATUS[l.status])}</li>`).join('')}</ul>`
        : '<p class="muted">Si eres <strong>menor de edad</strong>, necesitas un apoderado vinculado para acceder a tus cursos.</p>'}
      <form class="assign-row" id="add-guardian-form" novalidate>
        <input type="email" name="email" class="input-sm" placeholder="Correo de tu apoderado" required aria-label="Correo de tu apoderado">
        <button class="btn btn-primary btn-xs" type="submit">Agregar apoderado</button>
      </form>
      <p class="muted small">Tu apoderado debe tener una cuenta de <strong>Apoderado</strong> en el campus. Le pediremos que autorice el vínculo.</p>
      <div class="alert" id="add-guardian-msg" hidden></div>`;
    const f = $('#add-guardian-form');
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (!f.reportValidity()) return;
      setBusy(f, true);
      try {
        await api('/me/guardians', { method: 'POST', body: { email: f.email.value.trim() } });
        renderMyGuardians(holder);
      } catch (err) { showMsg($('#add-guardian-msg'), 'danger', esc(err.message)); setBusy(f, false); }
    });
  }

  /* ----- Apoderado: mis hijos ----- */
  function childrenBlock() {
    return {
      html: `<section class="panel-card"><div class="panel-card-head">
          <h2><i class="fa-solid fa-people-roof" aria-hidden="true"></i> Mis hijos</h2>
          <a class="btn btn-ghost btn-sm" href="#registrar-hijo"><i class="fa-solid fa-user-plus"></i> Registrar a mi hijo/a</a></div>
        <div id="children-box"><p class="muted">Cargando…</p></div></section>`,
      init: loadChildren
    };
  }

  async function loadChildren() {
    const box = $('#children-box');
    if (!box) return;
    try {
      const kids = await api('/me/children');
      if (!kids.length) {
        box.innerHTML = '<div class="empty-state"><p>Aún no tienes hijos vinculados. Regístralo con el formulario de abajo, o pídele que te agregue como apoderado desde su cuenta.</p></div>';
        return;
      }
      box.innerHTML = `<div class="course-list">${kids.map(k => `
        <article class="my-course">
          <div class="my-course-head">
            <div><h3>${esc(k.student.fullName)}</h3><p class="muted">${esc(k.student.email || 'Usuario: ' + (k.student.username || ''))}${k.relationship ? ' · ' + esc(k.relationship) : ''}</p></div>
            ${pill(k.linkStatus === 'PENDING_GUARDIAN' ? ['Espera tu autorización', 'warning'] : LINK_STATUS[k.linkStatus])}
          </div>
          ${k.linkStatus === 'PENDING_GUARDIAN' ? `
            <form class="authorize-form" data-student="${k.student.id}">
              <p class="muted small">${esc(k.student.fullName)} te indicó como su apoderado.</p>
              <div class="field"><label>Parentesco</label><input name="relationship" maxlength="40" placeholder="Madre, padre, tutor…"></div>
              <label class="field-check"><input type="checkbox" name="consent" required> <span>${CONSENT_TEXT}</span></label>
              <div><button class="btn btn-primary btn-xs" type="submit">Autorizar</button> <button class="btn btn-ghost btn-xs" type="button" data-decline="${k.student.id}">No soy su apoderado</button></div>
            </form>` : ''}
          ${k.linkStatus === 'PENDING_ADMIN' ? '<p class="muted small">El administrador está revisando el vínculo. Te avisaremos por correo.</p>' : ''}
          ${k.courses.length ? `<ul class="child-courses">${k.courses.map(c => {
            const pay = c.payment.paid ? pill(['Pagado', 'success'])
              : (c.access.live === 'PAYMENT_OVERDUE' || c.access.content === 'PAYMENT_OVERDUE') ? pill(['Pago vencido', 'danger'])
              : pill([`Pago pendiente · hasta ${new Date(c.payment.dueDate).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })}`, 'warning']);
            return `<li><strong>${esc(c.course.name)}</strong> ${pay}<br>
              <span class="muted">${fmtDay(c.group.startDate)} – ${fmtDay(c.group.endDate)}${c.group.schedule ? ' · ' + esc(c.group.schedule) : ''}${c.group.teachers.length ? ' · ' + c.group.teachers.map(esc).join(', ') : ''}</span>
              ${!c.payment.paid ? `<br><span class="muted">${soles(c.payment.amountCents - c.payment.paidCents)} por pagar</span>` : ''}</li>`;
          }).join('')}</ul>` : k.linkStatus === 'APPROVED' ? '<p class="muted small">Sin cursos matriculados todavía. Para inscribirlo, escríbenos por WhatsApp: el equipo académico lo matricula.</p>' : ''}
        </article>`).join('')}</div>`;

      box.querySelectorAll('.authorize-form').forEach(f => f.addEventListener('submit', async e => {
        e.preventDefault();
        if (!f.reportValidity()) return;
        try {
          await api(`/me/children/${f.dataset.student}/authorize`, { method: 'POST', body: { consent: true, relationship: f.relationship.value.trim() || undefined } });
          loadChildren();
        } catch (err) { alert(err.message); }
      }));
      box.querySelectorAll('[data-decline]').forEach(b => b.addEventListener('click', async () => {
        if (!confirm('¿Rechazar este vínculo?')) return;
        try { await api(`/me/children/${b.dataset.decline}/decline`, { method: 'POST' }); loadChildren(); } catch (err) { alert(err.message); }
      }));
    } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  function createChildBlock() {
    return {
      html: `
        <section class="panel-card" id="create-child-card">
          <h2><i class="fa-solid fa-user-plus" aria-hidden="true"></i> Registrar a mi hijo/a</h2>
          <p class="muted" style="margin-bottom:1rem">Creamos su cuenta del campus. Si no tiene correo, elige un nombre de usuario. El administrador revisará el registro.</p>
          <form id="child-form" class="form-grid" novalidate>
            <div class="field"><label for="ch-name">Nombres y apellidos</label><input id="ch-name" name="fullName" minlength="3" maxlength="120" required></div>
            <div class="field"><label for="ch-birth">Fecha de nacimiento</label><input id="ch-birth" name="birthDate" type="date" required></div>
            <div class="field"><label for="ch-email">Correo del menor <span class="muted">(opcional)</span></label><input id="ch-email" name="email" type="email"></div>
            <div class="field"><label for="ch-user">Usuario <span class="muted">(si no tiene correo)</span></label><input id="ch-user" name="username" pattern="[a-zA-Z0-9._\\-]{4,30}" placeholder="ej. sofia.perez"></div>
            <div class="field"><label for="ch-pass">Contraseña para su cuenta</label><input id="ch-pass" name="password" type="password" minlength="8" autocomplete="new-password" required></div>
            <div class="field"><label for="ch-rel">Parentesco</label><input id="ch-rel" name="relationship" maxlength="40" placeholder="Madre, padre, tutor…"></div>
            <label class="field-check full"><input type="checkbox" name="consent" required> <span>${CONSENT_TEXT}</span></label>
            <div class="full"><button class="btn btn-primary" type="submit">Registrar</button></div>
            <div class="alert full" id="child-msg" hidden></div>
          </form>
        </section>`,
      init() {
        const f = $('#child-form');
        f.addEventListener('submit', async e => {
          e.preventDefault();
          if (!f.reportValidity()) return;
          const email = f.email.value.trim(), username = f.username.value.trim();
          if (!email && !username) return showMsg($('#child-msg'), 'danger', 'Indica un correo o un nombre de usuario.');
          setBusy(f, true);
          try {
            const r = await api('/me/children', {
              method: 'POST',
              body: {
                fullName: f.fullName.value.trim(), birthDate: f.birthDate.value, password: f.password.value, consent: true,
                email: email || undefined, username: username || undefined, relationship: f.relationship.value.trim() || undefined
              }
            });
            f.reset();
            showMsg($('#child-msg'), 'success', `Listo. Cuando el administrador lo apruebe, podrá ingresar con <strong>${esc(r.login)}</strong> y la contraseña que elegiste.`);
            loadChildren();
          } catch (err) { showMsg($('#child-msg'), 'danger', esc(err.message)); }
          finally { setBusy(f, false); }
        });
      }
    };
  }

  /* ----- Admin: solicitudes de matrícula ANTERIORES -----
     Desde 2026-11-22 solo el admin matricula; este bloque aparece únicamente
     si quedan solicitudes hechas por alumnos/apoderados antes del cambio, para cerrarlas. */
  function enrollmentRequestsBlock() {
    return {
      html: `<section class="panel-card" id="enr-card" hidden><div class="panel-card-head">
          <h2><i class="fa-solid fa-file-signature" aria-hidden="true"></i> Solicitudes de matrícula anteriores</h2>
          <select id="enr-filter" class="input-sm" aria-label="Filtrar solicitudes">
            <option value="REQUESTED">Por revisar</option>
            <option value="PENDING_GUARDIAN">Esperando al apoderado</option>
            <option value="REJECTED">Rechazadas</option>
          </select></div>
        <div id="enr-box"><p class="muted">Cargando…</p></div></section>`,
      async init() {
        const [a, b] = await Promise.all(['REQUESTED', 'PENDING_GUARDIAN'].map(s => api(`/admin/enrollments?status=${s}`).catch(() => [])));
        if (!a.length && !b.length) { $('#enr-card').remove(); return; }
        $('#enr-card').hidden = false;
        if (!a.length) $('#enr-filter').value = 'PENDING_GUARDIAN';
        $('#enr-filter').addEventListener('change', loadEnrollmentRequests);
        loadEnrollmentRequests();
      }
    };
  }

  async function loadEnrollmentRequests() {
    const box = $('#enr-box');
    if (!box) return;
    const status = $('#enr-filter').value;
    try {
      const list = await api(`/admin/enrollments?status=${status}`);
      if (!list.length) { box.innerHTML = '<p class="muted">No hay solicitudes en este estado.</p>'; return; }
      box.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th>Alumno</th><th>Curso / grupo</th><th>Cupos</th><th>Fecha</th><th></th></tr></thead>
        <tbody>${list.map(r => `<tr>
          <td><strong>${esc(r.student.fullName)}</strong> ${r.student.minor ? '<span class="badge">Menor</span>' : ''}<br>
            <span class="muted">${esc(r.student.email || r.student.username || '')}${r.student.phone ? ' · ' + esc(r.student.phone) : ''}</span>
            ${r.guardians.length ? `<br><span class="muted small">Apoderado: ${r.guardians.map(g => esc(g.fullName) + (g.phone ? ' (' + esc(g.phone) + ')' : '')).join(', ')}</span>` : ''}
            ${r.requestedBy ? `<br><span class="muted small">Pedida por: ${esc(r.requestedBy)}</span>` : ''}
            ${r.guardianApproved && r.student.minor ? '<br><span class="status-pill st-success">Autorizada por el apoderado</span>' : ''}</td>
          <td>${esc(r.course)}<br><span class="muted">${esc(r.group.code)} · inicia ${fmtDay(r.group.startDate)}</span></td>
          <td>${r.group.approved} / ${r.group.capacity}</td>
          <td class="muted">${fmtDate(r.createdAt)}${r.reviewNotes ? `<br>${esc(r.reviewNotes)}` : ''}</td>
          <td class="actions">${r.status === 'REQUESTED' ? `<button class="btn btn-primary btn-xs" data-enr-approve="${r.id}" data-price="${r.priceCents}">Aprobar</button>` : ''}
            ${['REQUESTED', 'PENDING_GUARDIAN'].includes(r.status) ? `<button class="btn btn-ghost btn-xs" data-enr-reject="${r.id}">Rechazar</button>` : ''}</td>
        </tr>`).join('')}</tbody></table></div>`;
      box.querySelectorAll('[data-enr-approve]').forEach(b => b.addEventListener('click', async () => {
        const d = prompt(`Precio: ${soles(Number(b.dataset.price))}. Descuento en soles (deja vacío si no hay):`, '');
        if (d === null) return;
        const discountCents = toCents(d.trim());
        if (d.trim() && discountCents === undefined) return alert('Descuento inválido.');
        try {
          await api(`/admin/enrollments/${b.dataset.enrApprove}/approve`, { method: 'POST', body: discountCents ? { discountCents } : {} });
          loadEnrollmentRequests(); loadGroups();
        } catch (err) { alert(err.message); }
      }));
      box.querySelectorAll('[data-enr-reject]').forEach(b => b.addEventListener('click', async () => {
        const notes = prompt('Motivo del rechazo (se enviará por correo):');
        if (notes === null) return;
        try { await api(`/admin/enrollments/${b.dataset.enrReject}/reject`, { method: 'POST', body: notes.trim() ? { notes: notes.trim() } : {} }); loadEnrollmentRequests(); loadGroups(); }
        catch (err) { alert(err.message); }
      }));
    } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  /* ----- Admin: vínculos apoderado–alumno ----- */
  function guardianLinksBlock() {
    return {
      html: `<section class="panel-card"><div class="panel-card-head">
          <h2><i class="fa-solid fa-people-roof" aria-hidden="true"></i> Vínculos apoderado–alumno</h2>
          <select id="links-filter" class="input-sm" aria-label="Filtrar vínculos">
            <option value="PENDING_ADMIN">Por aprobar</option>
            <option value="PENDING_GUARDIAN">Esperando al apoderado</option>
            <option value="APPROVED">Aprobados</option>
          </select></div>
        <div id="links-box"><p class="muted">Cargando…</p></div></section>`,
      init() {
        $('#links-filter').addEventListener('change', loadLinks);
        loadLinks();
      }
    };
  }

  async function loadLinks() {
    const box = $('#links-box');
    if (!box) return;
    const status = $('#links-filter').value;
    try {
      const list = await api(`/admin/guardian-links?status=${status}`);
      if (!list.length) { box.innerHTML = '<p class="muted">No hay vínculos en este estado.</p>'; return; }
      box.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th>Alumno</th><th>Apoderado</th><th>Consentimiento</th><th></th></tr></thead>
        <tbody>${list.map(l => {
          const [sl, st] = STATUS_LABEL[l.student.status] || [l.student.status, 'info'];
          const guardianOk = l.guardian.status === 'ACTIVE' && l.guardian.isGuardian;
          return `<tr>
            <td><strong>${esc(l.student.fullName)}</strong> ${l.student.minor ? '<span class="badge">Menor</span>' : ''}<br>
              <span class="muted">${esc(l.student.email || 'Usuario: ' + (l.student.username || ''))}${l.student.birthDate ? ' · Nac. ' + fmtDay(l.student.birthDate) : ''}</span><br>
              <span class="status-pill st-${st}">Cuenta: ${sl}</span></td>
            <td><strong>${esc(l.guardian.fullName)}</strong>${l.relationship ? ` <span class="muted">(${esc(l.relationship)})</span>` : ''}<br>
              <span class="muted">${esc(l.guardian.email || '')}${l.guardian.phone ? ' · ' + esc(l.guardian.phone) : ''}${l.guardian.document ? ' · ' + esc(l.guardian.document) : ''}</span>
              ${guardianOk ? '' : '<br><span class="status-pill st-warning">Cuenta de apoderado sin aprobar</span>'}</td>
            <td class="muted">${l.consentAt ? fmtDate(l.consentAt) : '—'}</td>
            <td class="actions">${l.status === 'PENDING_ADMIN' ? `<button class="btn btn-primary btn-xs" data-link-ok="${l.student.id}|${l.guardian.id}" ${guardianOk ? '' : 'disabled title="Aprueba primero la cuenta del apoderado"'}>Aprobar</button>` : ''}
              <button class="btn btn-ghost btn-xs" data-link-no="${l.student.id}|${l.guardian.id}">${l.status === 'APPROVED' ? 'Anular' : 'Rechazar'}</button></td>
          </tr>`;
        }).join('')}</tbody></table></div>
        <p class="muted small">Al aprobar un vínculo, si la cuenta del menor sigue pendiente, también queda aprobada como alumno.</p>`;
      box.querySelectorAll('[data-link-ok]').forEach(b => b.addEventListener('click', async () => {
        const [s, g] = b.dataset.linkOk.split('|');
        try { await api(`/admin/guardian-links/${s}/${g}/approve`, { method: 'POST' }); loadLinks(); loadRequests(); consoleRefresh(); }
        catch (err) { alert(err.message); }
      }));
      box.querySelectorAll('[data-link-no]').forEach(b => b.addEventListener('click', async () => {
        const reason = prompt('Motivo (se enviará al apoderado):');
        if (reason === null) return;
        const [s, g] = b.dataset.linkNo.split('|');
        try { await api(`/admin/guardian-links/${s}/${g}/revoke`, { method: 'POST', body: reason.trim() ? { reason: reason.trim() } : {} }); loadLinks(); }
        catch (err) { alert(err.message); }
      }));
    } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  /* ----- Admin: prematrículas ----- */
  function preEnrollmentsBlock() {
    return {
      html: `
        <section class="panel-card">
          <div class="panel-card-head">
            <h2><i class="fa-solid fa-user-clock" aria-hidden="true"></i> Prematrículas</h2>
            <button class="btn btn-primary btn-sm" id="new-pre-btn"><i class="fa-solid fa-plus"></i> Nueva prematrícula</button>
          </div>
          <p class="muted" style="margin-bottom:1rem">Registra a un alumno antes de que tenga cuenta. Le llegará un correo; al crear su cuenta con ese correo, la confirma y tú verificas la vinculación.</p>
          <form id="pre-form" class="form-grid group-form" hidden novalidate>
            <div class="field full"><label for="pre-group">Grupo</label><select id="pre-group" name="groupId" required></select></div>
            <div class="field"><label for="pre-name">Nombres y apellidos</label><input id="pre-name" name="fullName" minlength="3" maxlength="120" required></div>
            <div class="field"><label for="pre-email">Correo del alumno</label><input id="pre-email" name="email" type="email" required></div>
            <div class="field"><label for="pre-phone">Celular <span class="muted">(opcional)</span></label><input id="pre-phone" name="phone" type="tel" pattern="[0-9 +]{9,15}"></div>
            <div class="field"><label for="pre-birth">Fecha de nacimiento <span class="muted">(opcional)</span></label><input id="pre-birth" name="birthDate" type="date"></div>
            <div class="field"><label for="pre-disc">Descuento en soles <span class="muted">(opcional)</span></label><input id="pre-disc" name="discount" inputmode="decimal" placeholder="0"></div>
            <div class="field"><label for="pre-notes">Notas <span class="muted">(opcional)</span></label><input id="pre-notes" name="notes" maxlength="500"></div>
            <div class="full"><button class="btn btn-primary" type="submit">Registrar</button> <button class="btn btn-ghost" type="button" id="cancel-pre">Cancelar</button></div>
            <div class="alert full" id="pre-msg" hidden></div>
          </form>
          <div id="pre-box"><p class="muted">Cargando…</p></div>
        </section>`,
      init() {
        const f = $('#pre-form');
        $('#new-pre-btn').addEventListener('click', async () => {
          f.hidden = !f.hidden;
          if (!f.hidden) {
            const groups = (await api('/admin/groups').catch(() => [])).filter(g => !['CANCELLED', 'FINISHED'].includes(g.status));
            f.groupId.innerHTML = groups.length
              ? groups.map(g => `<option value="${g.id}">${esc(g.course.name)} · ${esc(g.code)} · inicia ${fmtDay(g.startDate)}</option>`).join('')
              : '<option value="">Primero crea un grupo</option>';
          }
        });
        $('#cancel-pre').addEventListener('click', () => { f.hidden = true; });
        f.addEventListener('submit', async e => {
          e.preventDefault();
          if (!f.reportValidity()) return;
          const discountCents = toCents(f.discount.value.trim());
          if (f.discount.value.trim() && discountCents === undefined) return showMsg($('#pre-msg'), 'danger', 'Descuento inválido.');
          const body = { groupId: f.groupId.value, fullName: f.fullName.value.trim(), email: f.email.value.trim() };
          if (f.phone.value.trim()) body.phone = f.phone.value.trim();
          if (f.birthDate.value) body.birthDate = f.birthDate.value;
          if (discountCents) body.discountCents = discountCents;
          if (f.notes.value.trim()) body.notes = f.notes.value.trim();
          setBusy(f, true);
          try {
            await api('/admin/pre-enrollments', { method: 'POST', body });
            f.reset(); f.hidden = true;
            loadPreEnrollments(); loadGroups();
          } catch (err) { showMsg($('#pre-msg'), 'danger', esc(err.message)); }
          finally { setBusy(f, false); }
        });
        loadPreEnrollments();
      }
    };
  }

  async function loadPreEnrollments() {
    const box = $('#pre-box');
    if (!box) return;
    try {
      const list = await api('/admin/pre-enrollments');
      if (!list.length) { box.innerHTML = '<p class="muted">No hay prematrículas en curso.</p>'; return; }
      box.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th>Persona</th><th>Curso / grupo</th><th>Estado</th><th></th></tr></thead>
        <tbody>${list.map(p => `<tr>
          <td><strong>${esc(p.fullName)}</strong><br><span class="muted">${esc(p.email)}${p.phone ? ' · ' + esc(p.phone) : ''}</span>
            ${p.discountCents ? `<br><span class="muted small">Descuento ${soles(p.discountCents)}</span>` : ''}${p.notes ? `<br><span class="muted small">${esc(p.notes)}</span>` : ''}</td>
          <td>${esc(p.course)}<br><span class="muted">${esc(p.group.code)} · inicia ${fmtDay(p.group.startDate)}</span></td>
          <td>${pill(PRE_STATUS[p.status])}
            ${p.claimedBy ? `<br><span class="small">Por: ${esc(p.claimedBy.fullName)} (${esc(p.claimedBy.email || '')})</span>` : ''}
            ${p.existingAccount ? `<br><span class="small muted">Ya existe la cuenta: ${esc(p.existingAccount.fullName)}</span>` : ''}</td>
          <td class="actions">
            ${p.status === 'CLAIMED' ? `<button class="btn btn-primary btn-xs" data-pre-ok="${p.id}">Confirmar</button> <button class="btn btn-ghost btn-xs" data-pre-no="${p.id}">No es</button>` : ''}
            ${p.status === 'PENDING' && p.existingAccount ? `<button class="btn btn-primary btn-xs" data-pre-link="${p.id}" data-user="${p.existingAccount.id}" data-name="${esc(p.existingAccount.fullName)}">Vincular</button>` : ''}
            ${p.status === 'PENDING' ? `<button class="btn btn-ghost btn-xs" data-pre-search="${p.id}">Vincular a otra cuenta…</button>` : ''}
            <button class="btn btn-ghost btn-xs" data-pre-cancel="${p.id}">Anular</button></td>
        </tr>`).join('')}</tbody></table></div>
        <p class="muted small">"Vincular" crea la matrícula aprobada. Si la cuenta seguía pendiente, queda aprobada como alumno.</p>`;

      const run = async fn => { try { await fn(); consoleRefresh(); loadPreEnrollments(); loadGroups(); loadRequests(); } catch (err) { alert(err.message); } };
      box.querySelectorAll('[data-pre-ok]').forEach(b => b.addEventListener('click', () => run(() => api(`/admin/pre-enrollments/${b.dataset.preOk}/approve-claim`, { method: 'POST' }))));
      box.querySelectorAll('[data-pre-no]').forEach(b => b.addEventListener('click', () => {
        const notes = prompt('Motivo (se enviará a quien la reclamó):');
        if (notes !== null) run(() => api(`/admin/pre-enrollments/${b.dataset.preNo}/reject-claim`, { method: 'POST', body: notes.trim() ? { notes: notes.trim() } : {} }));
      }));
      box.querySelectorAll('[data-pre-link]').forEach(b => b.addEventListener('click', () => {
        if (confirm(`¿Vincular a la cuenta de ${b.dataset.name} y crear la matrícula?`)) run(() => api(`/admin/pre-enrollments/${b.dataset.preLink}/link`, { method: 'POST', body: { userId: b.dataset.user } }));
      }));
      box.querySelectorAll('[data-pre-search]').forEach(b => b.addEventListener('click', async () => {
        const q = prompt('Escribe el correo, usuario o nombre de la cuenta a vincular:');
        if (!q || !q.trim()) return;
        const users = (await api(`/admin/users?q=${encodeURIComponent(q.trim())}`).catch(() => []))
          .filter(u => ['ACTIVE', 'PENDING_APPROVAL'].includes(u.status));
        if (!users.length) return alert('No hay cuentas activas o pendientes que coincidan.');
        if (users.length > 1) return alert(`Hay ${users.length} cuentas que coinciden. Escribe el correo completo.`);
        const u = users[0];
        if (confirm(`¿Vincular a ${u.fullName} (${u.email || u.username})?`)) run(() => api(`/admin/pre-enrollments/${b.dataset.preSearch}/link`, { method: 'POST', body: { userId: u.id } }));
      }));
      box.querySelectorAll('[data-pre-cancel]').forEach(b => b.addEventListener('click', () => {
        if (confirm('¿Anular esta prematrícula?')) run(() => api(`/admin/pre-enrollments/${b.dataset.preCancel}/cancel`, { method: 'POST' }));
      }));
    } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  /* ----- Docentes del portal (ADMIN y CONTENT_EDITOR) ----- */
  // Igual que TEACHER_PHOTO_RULES del backend (que es quien valida de verdad).
  const PT_PHOTO = { formats: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 2 * 1024 * 1024, minSide: 300, maxSide: 6000, output: 480 };
  function portalTeachersBlock() {
    return {
      html: `
        <section class="panel-card">
          <div class="panel-card-head">
            <h2><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i> Docentes del portal</h2>
            <button class="btn btn-primary btn-sm" id="pt-new"><i class="fa-solid fa-plus"></i> Nuevo docente</button>
          </div>
          <p class="muted" style="margin-bottom:1rem">Lo que publiques aquí aparece en la portada, en la página Docentes y en la ficha de los cursos que dicta. Solo se muestran los docentes marcados como <strong>publicados</strong>.</p>
          <form id="pt-form" class="form-grid group-form" hidden novalidate>
            <input type="hidden" name="id">
            <div class="field"><label for="pt-name">Nombre completo</label><input id="pt-name" name="name" minlength="3" maxlength="120" required></div>
            <div class="field"><label for="pt-title">Especialidad o cargo</label><input id="pt-title" name="title" minlength="3" maxlength="140" required placeholder="Ej.: Ingeniero de software · Python e IA"></div>
            <div class="field full"><label for="pt-bio">Reseña <span class="muted">(opcional, máx. 1200 caracteres)</span></label><textarea id="pt-bio" name="bio" maxlength="1200" rows="4"></textarea></div>
            <div class="field"><label for="pt-linkedin">LinkedIn <span class="muted">(opcional)</span></label><input id="pt-linkedin" name="linkedinUrl" type="url" placeholder="https://www.linkedin.com/in/…"></div>
            <div class="field"><label for="pt-order">Orden <span class="muted">(menor = primero)</span></label><input id="pt-order" name="sortOrder" type="number" min="0" max="9999" value="100"></div>
            <fieldset class="field full"><legend class="muted small">Cursos que dicta</legend><div class="pt-courses" id="pt-courses"></div></fieldset>
            <label class="field-check full"><input type="checkbox" name="published"> <span>Publicado (visible en la página)</span></label>
            <div class="full"><button class="btn btn-primary" type="submit">Guardar</button> <button class="btn btn-ghost" type="button" id="pt-cancel">Cancelar</button></div>
            <div class="alert full" id="pt-msg" hidden></div>
          </form>
          <section class="panel-card course-image-card" id="pt-photo-card" hidden>
            <h3><i class="fa-solid fa-image" aria-hidden="true"></i> Foto del docente</h3>
            <div class="course-image-layout">
              <div class="course-image-preview teacher-photo-preview" id="pt-photo-preview"></div>
              <div>
                <ul class="image-rules small">
                  <li><strong>Formato:</strong> JPG, PNG o WebP</li>
                  <li><strong>Tamaño recomendado:</strong> 600 × 600 px o más, cuadrada o vertical</li>
                  <li><strong>Mínimo:</strong> ${PT_PHOTO.minSide} × ${PT_PHOTO.minSide} px · <strong>Peso máximo:</strong> 2 MB</li>
                  <li>Se recorta en cuadrado centrando el rostro: usa una foto de frente, con buena luz y fondo limpio.</li>
                </ul>
                <p class="muted small" id="pt-photo-current"></p>
                <div class="form-grid">
                  <div class="field full"><label for="pt-photo">Archivo</label><input id="pt-photo" type="file" accept="image/jpeg,image/png,image/webp"><small class="muted" id="pt-photo-info"></small></div>
                  <div class="full"><button class="btn btn-primary btn-sm" type="button" id="pt-photo-upload">Subir foto</button>
                    <button class="btn btn-ghost btn-sm btn-danger-ghost" type="button" id="pt-photo-remove" hidden>Quitar foto</button></div>
                  <div class="alert full" id="pt-photo-msg" hidden></div>
                </div>
              </div>
            </div>
          </section>
          <div id="pt-box"><p class="muted">Cargando…</p></div>
        </section>`,
      async init() {
        const f = $('#pt-form');
        const courses = await api('/admin/courses').catch(() => []);
        $('#pt-courses').innerHTML = courses.length
          ? courses.map(c => `<label class="field-check"><input type="checkbox" name="courseSlugs" value="${esc(c.slug)}"> <span>${esc(c.name)}</span></label>`).join('')
          : '<p class="muted small">Aún no hay cursos.</p>';
        let list = [];
        const card = $('#pt-photo-card'), file = $('#pt-photo'), info = $('#pt-photo-info'), upBtn = $('#pt-photo-upload');
        const photoMsg = (kind, text) => showMsg($('#pt-photo-msg'), kind, text);
        // Foto actual (o aviso si no tiene) y botones según el estado.
        const photoPreview = t => {
          const has = !!(t && t.photoUrl);
          $('#pt-photo-preview').innerHTML = has
            ? `<img src="${esc(API_BASE + t.photoUrl)}" alt="">`
            : '<span class="muted small">Sin foto: la web muestra un ícono de persona.</span>';
          $('#pt-photo-current').textContent = has ? `Actual: ${PT_PHOTO.output} × ${PT_PHOTO.output} px · WEBP (optimizada para la web)` : '';
          $('#pt-photo-remove').hidden = !has;
          file.value = ''; info.textContent = ''; info.className = 'muted';
          upBtn.hidden = !(t && t.id);   // en un docente nuevo la foto se sube al pulsar Guardar
          if (!(t && t.id)) { info.textContent = 'Elige la foto ahora y se subirá al guardar el docente.'; }
          $('#pt-photo-msg').hidden = true;
        };
        const photoProblems = () => (info.classList.contains('text-danger') ? info.textContent : '');
        const uploadPhoto = async id => {
          const fd = new FormData();
          fd.append('photo', file.files[0]);
          return api(`/admin/teachers/${id}/photo`, { method: 'PUT', body: fd });
        };
        const open = t => {
          f.reset();
          f.id.value = t ? t.id : '';
          f.name.value = t ? t.name : '';
          f.title.value = t ? t.title : '';
          f.bio.value = t && t.bio ? t.bio : '';
          f.linkedinUrl.value = t && t.linkedinUrl ? t.linkedinUrl : '';
          f.sortOrder.value = t ? t.sortOrder : 100;
          f.published.checked = !!(t && t.published);
          f.querySelectorAll('[name=courseSlugs]').forEach(cb => { cb.checked = !!(t && t.courseSlugs.includes(cb.value)); });
          photoPreview(t);
          $('#pt-msg').hidden = true;
          f.hidden = false;
          card.hidden = false;
          f.name.focus();
        };
        const load = async () => {
          const box = $('#pt-box');
          try {
            list = await api('/admin/teachers');
            if (!list.length) { box.innerHTML = '<p class="muted">Aún no hay docentes. Crea el primero con "Nuevo docente".</p>'; return; }
            const names = Object.fromEntries(courses.map(c => [c.slug, c.name]));
            box.innerHTML = `<div class="table-wrap"><table class="table">
              <thead><tr><th></th><th>Docente</th><th>Cursos</th><th>Estado</th><th></th></tr></thead>
              <tbody>${list.map(t => `<tr>
                <td><div class="teacher-photo xs">${t.photoUrl ? `<img src="${esc(API_BASE + t.photoUrl)}" alt="">` : '<i class="fa-solid fa-user"></i>'}</div></td>
                <td><strong>${esc(t.name)}</strong><br><span class="muted small">${esc(t.title)}</span></td>
                <td class="small">${t.courseSlugs.map(sl => esc(names[sl] || sl)).join('<br>') || '<span class="muted">—</span>'}</td>
                <td>${pill(t.published ? ['Publicado', 'success'] : ['Oculto', 'muted'])}<br><span class="muted small">Orden ${t.sortOrder}</span></td>
                <td class="actions"><button class="btn btn-ghost btn-xs" data-pt-edit="${t.id}">Editar</button>
                  <button class="btn btn-ghost btn-xs" data-pt-toggle="${t.id}">${t.published ? 'Ocultar' : 'Publicar'}</button>
                  <button class="btn btn-ghost btn-xs" data-pt-del="${t.id}">Eliminar</button></td>
              </tr>`).join('')}</tbody></table></div>`;
            box.querySelectorAll('[data-pt-edit]').forEach(b => b.addEventListener('click', () => open(list.find(t => t.id === b.dataset.ptEdit))));
            box.querySelectorAll('[data-pt-toggle]').forEach(b => b.addEventListener('click', async () => {
              const t = list.find(x => x.id === b.dataset.ptToggle);
              try { await api(`/admin/teachers/${t.id}`, { method: 'PATCH', body: { published: !t.published } }); load(); } catch (err) { alert(err.message); }
            }));
            box.querySelectorAll('[data-pt-del]').forEach(b => b.addEventListener('click', async () => {
              const t = list.find(x => x.id === b.dataset.ptDel);
              if (!confirm(`¿Eliminar a ${t.name} de la página? Esta acción no se puede deshacer.`)) return;
              try { await api(`/admin/teachers/${t.id}`, { method: 'DELETE' }); if (f.id.value === t.id) { f.hidden = true; card.hidden = true; } load(); } catch (err) { alert(err.message); }
            }));
          } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
        };
        $('#pt-new').addEventListener('click', () => open(null));
        $('#pt-cancel').addEventListener('click', () => { f.hidden = true; card.hidden = true; });
        f.addEventListener('submit', async e => {
          e.preventDefault();
          if (!f.reportValidity()) return;
          const staged = !f.id.value && file.files[0];
          if (staged && photoProblems()) return showMsg($('#pt-msg'), 'danger', 'Revisa la foto: ' + esc(photoProblems()));
          const body = {
            name: f.name.value.trim(), title: f.title.value.trim(), bio: f.bio.value.trim(), linkedinUrl: f.linkedinUrl.value.trim(),
            sortOrder: Number(f.sortOrder.value || 100), published: f.published.checked,
            courseSlugs: [...f.querySelectorAll('[name=courseSlugs]:checked')].map(cb => cb.value)
          };
          setBusy(f, true);
          try {
            const id = f.id.value;
            const t = await api(id ? `/admin/teachers/${id}` : '/admin/teachers', { method: id ? 'PATCH' : 'POST', body });
            let photoErr = null;
            if (staged) { try { await uploadPhoto(t.id); } catch (err) { photoErr = err.message; } }
            await load();
            if (!id) {
              open(list.find(x => x.id === t.id));
              if (photoErr) showMsg($('#pt-msg'), 'danger', `Docente creado, pero la foto no se pudo subir: ${esc(photoErr)} Puedes intentarlo de nuevo abajo.`);
              else showMsg($('#pt-msg'), 'success', staged ? 'Docente creado con su foto.' : 'Docente creado. Puedes subir su foto abajo.');
            } else showMsg($('#pt-msg'), 'success', 'Cambios guardados.');
          } catch (err) { showMsg($('#pt-msg'), 'danger', esc(err.message)); }
          finally { setBusy(f, false); }
        });
        // Validación en el navegador (formato, peso, medidas) y vista previa, igual que la imagen de los cursos.
        file.addEventListener('change', () => {
          info.textContent = ''; info.className = 'muted'; $('#pt-photo-msg').hidden = true;
          const fl = file.files[0];
          if (!fl) return;
          // Vista previa como data: URL (la CSP del campus permite img-src 'self' data:, no blob:).
          const reader = new FileReader();
          reader.onerror = () => { info.textContent = 'No se pudo mostrar la vista previa; al subirla, el servidor la revisará.'; info.className = 'small muted'; };
          reader.onload = () => {
            const url = reader.result;
            const im = new Image();
            im.onload = () => {
              const w = im.naturalWidth, h = im.naturalHeight, issues = [];
              if (!PT_PHOTO.formats.includes(fl.type)) issues.push('formato no admitido');
              if (fl.size > PT_PHOTO.maxBytes) issues.push(`pesa ${(fl.size / 1024 / 1024).toFixed(1)} MB (máx. 2 MB)`);
              if (Math.min(w, h) < PT_PHOTO.minSide) issues.push(`es menor que ${PT_PHOTO.minSide} × ${PT_PHOTO.minSide} px`);
              if (w > PT_PHOTO.maxSide || h > PT_PHOTO.maxSide) issues.push(`supera ${PT_PHOTO.maxSide} × ${PT_PHOTO.maxSide} px`);
              const hint = !issues.length && w / h > 1.4 ? ' — es muy horizontal: se recortarán los lados' : '';
              info.textContent = `${w} × ${h} px · ${(fl.size / 1024).toFixed(0)} KB${issues.length ? ` — ${issues.join(', ')}` : ` — ✓ lista para subir${hint}`}`;
              info.className = issues.length ? 'small text-danger' : 'small text-success';
              $('#pt-photo-preview').innerHTML = `<img src="${url}" alt="">`;
            };
            // Si el navegador no puede mostrarla, no se bloquea: el servidor la valida al subir.
            im.onerror = () => { info.textContent = `${(fl.size / 1024).toFixed(0)} KB — no se pudo mostrar la vista previa; al subirla, el servidor la revisará.`; info.className = 'small muted'; };
            im.src = url;
          };
          reader.readAsDataURL(fl);
        });
        upBtn.addEventListener('click', async () => {
          if (!file.files[0]) return photoMsg('danger', 'Elige una foto.');
          if (photoProblems()) return photoMsg('danger', 'Revisa la foto: ' + esc(photoProblems()));
          upBtn.disabled = true;
          try {
            const t = await uploadPhoto(f.id.value);
            await load();
            photoPreview(list.find(x => x.id === t.id) || t);
            photoMsg('success', 'Foto guardada.');
          } catch (err) { photoMsg('danger', esc(err.message)); }
          finally { upBtn.disabled = false; }
        });
        $('#pt-photo-remove').addEventListener('click', async () => {
          if (!confirm('¿Quitar la foto? La web mostrará un ícono de persona.')) return;
          try { await api(`/admin/teachers/${f.id.value}/photo`, { method: 'DELETE' }); await load(); photoPreview(list.find(x => x.id === f.id.value)); }
          catch (err) { photoMsg('danger', esc(err.message)); }
        });
        load();
      }
    };
  }

  /* ----- Admin: Libro de Reclamaciones ----- */
  function complaintsBlock() {
    return {
      html: `
        <section class="panel-card">
          <div class="panel-card-head"><h2><i class="fa-solid fa-book-open-reader" aria-hidden="true"></i> Libro de Reclamaciones</h2></div>
          <p class="muted" style="margin-bottom:1rem">Hojas enviadas desde el portal. La ley exige responder en un máximo de 15 días hábiles; la respuesta se envía por correo al consumidor y no se puede editar después.</p>
          <div id="complaints-box"><p class="muted">Cargando…</p></div>
        </section>`,
      init() { loadComplaints(); }
    };
  }

  async function loadComplaints() {
    const box = $('#complaints-box');
    if (!box) return;
    try {
      const list = await api('/admin/complaints');
      if (!list.length) { box.innerHTML = '<p class="muted">No hay hojas de reclamación.</p>'; return; }
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
      const docLabel = { DNI: 'DNI', CE: 'CE', PASAPORTE: 'Pasaporte' };
      box.innerHTML = list.map(c => {
        const late = c.status === 'RECEIVED' && c.dueDate < today;
        const state = c.status === 'ANSWERED' ? pill(['Respondida', 'success']) : pill([late ? 'Plazo vencido' : 'Por responder', late ? 'danger' : 'warning']);
        return `
          <details class="complaint-item"${c.status === 'RECEIVED' ? ' open' : ''}>
            <summary>
              <strong>N.° ${esc(c.code)}</strong> · ${c.kind === 'RECLAMO' ? 'Reclamo' : 'Queja'} · ${esc(c.fullName)}
              <span class="complaint-meta">${state} <span class="muted small">Recibida ${new Date(c.createdAt).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })} · responder hasta ${fmtDay(c.dueDate)}</span></span>
            </summary>
            <div class="complaint-body">
              <ul class="method-list">
                <li class="method-row"><span><strong>Documento</strong></span><span>${esc(docLabel[c.documentType] || c.documentType)} ${esc(c.documentNumber)}</span></li>
                <li class="method-row"><span><strong>Contacto</strong></span><span>${esc(c.email)} · ${esc(c.phone)}</span></li>
                <li class="method-row"><span><strong>Domicilio</strong></span><span>${esc(c.address)}</span></li>
                ${c.isMinor ? `<li class="method-row"><span><strong>Menor de edad</strong></span><span>Apoderado: ${esc(c.guardianName || '—')}</span></li>` : ''}
                <li class="method-row"><span><strong>${c.itemType === 'PRODUCTO' ? 'Producto' : 'Servicio'}</strong></span><span>${esc(c.itemDescription)}${c.amountCents != null ? ` · ${soles(c.amountCents)}` : ''}</span></li>
              </ul>
              <h3>Detalle</h3><p class="pre-wrap">${esc(c.detail)}</p>
              <h3>Pedido</h3><p class="pre-wrap">${esc(c.request)}</p>
              ${c.status === 'ANSWERED'
                ? `<h3>Respuesta</h3><p class="pre-wrap">${esc(c.response)}</p><p class="muted small">Respondida el ${new Date(c.respondedAt).toLocaleString('es-PE')}${c.respondedBy ? ` por ${esc(c.respondedBy.fullName)}` : ''}.</p>`
                : `<form class="complaint-reply" data-complaint="${c.id}" novalidate>
                    <div class="field"><label for="cr-${c.id}">Respuesta (se envía por correo a ${esc(c.email)})</label>
                      <textarea id="cr-${c.id}" name="response" rows="5" minlength="10" maxlength="5000" required></textarea></div>
                    <button class="btn btn-primary btn-sm" type="submit"><i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Enviar respuesta</button>
                    <div class="alert" hidden></div>
                  </form>`}
            </div>
          </details>`;
      }).join('');
      box.querySelectorAll('.complaint-reply').forEach(f => f.addEventListener('submit', async e => {
        e.preventDefault();
        if (!f.reportValidity()) return;
        if (!confirm('¿Enviar esta respuesta al consumidor? No se podrá modificar después.')) return;
        setBusy(f, true);
        try {
          await api(`/admin/complaints/${f.dataset.complaint}/respond`, { method: 'POST', body: { response: f.response.value.trim() } });
          consoleRefresh(); loadComplaints();
        } catch (err) { showMsg(f.querySelector('.alert'), 'danger', esc(err.message)); }
        finally { setBusy(f, false); }
      }));
    } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  /* ----- Admin: cursos y temario ----- */
  /* ----- Cursos: ficha pública (Administrador y Editor de contenido) -----
     Lo que se guarda aquí es lo que muestra el portal (www.emcacademy.pe). */
  const COURSE_AREA_LABEL = { programacion: 'Programación', ia: 'Inteligencia Artificial', ciberseguridad: 'Ciberseguridad', kids: 'Kids & Teens' };
  let courseOptions = null;
  const loadCourseOptions = async () => (courseOptions = courseOptions || await api('/admin/courses/options'));
  const imgSrc = url => (url ? `${API_BASE}${url}` : '');
  const fmtSoles = cents => (cents == null ? '' : (cents / 100).toFixed(2).replace(/\.00$/, ''));

  function coursesBlock(canDelete) {
    return {
      html: `<section class="panel-card">
          <div class="panel-card-head"><h2><i class="fa-solid fa-book" aria-hidden="true"></i> Cursos del portal</h2>
            <button class="btn btn-primary btn-sm" type="button" id="new-course"><i class="fa-solid fa-plus" aria-hidden="true"></i> Nuevo curso</button></div>
          <p class="muted small">Lo que guardes aquí se publica en <strong>www.emcacademy.pe</strong> al recargar la página. Un curso en <strong>Borrador</strong> no se ve en la web.</p>
          <div id="courses-box"><p class="muted">Cargando…</p></div>
          <div id="course-edit"></div></section>`,
      init: () => {
        $('#new-course').addEventListener('click', () => editCourse(null, canDelete));
        loadCourses(canDelete);
      }
    };
  }

  async function loadCourses(canDelete) {
    const box = $('#courses-box');
    if (!box) return;
    try {
      const list = await api('/admin/courses');
      box.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th></th><th>Curso</th><th>Área</th><th>Precio</th><th>Orden</th><th>Estado</th><th></th></tr></thead>
        <tbody>${list.map(c => `<tr>
          <td class="course-thumb-cell">${c.image
            ? `<img class="course-thumb" src="${esc(imgSrc(`/courses/${c.slug}/image?v=${new Date(c.image.updatedAt).getTime()}`))}" alt="">`
            : `<span class="course-thumb course-thumb-icon"><i class="${esc(c.icon)}" aria-hidden="true"></i></span>`}</td>
          <td><strong>${esc(c.name)}</strong><br><span class="muted small">${c.line === 'KIDS_TEENS' ? `Kids &amp; Teens${c.level ? ` · nivel ${c.level}` : ''}` : 'Programa'} · ${c.totalHours} h</span></td>
          <td class="muted">${esc(COURSE_AREA_LABEL[c.area] || c.area)}</td>
          <td class="nowrap">${c.regularPriceCents ? `<s class="muted">${soles(c.regularPriceCents)}</s> ` : ''}${soles(c.priceCents)}</td>
          <td class="muted">${c.sortOrder}</td>
          <td>${pill(COURSE_STATUS[c.status] || [c.status, 'info'])}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-edit-course="${c.id}">Editar</button>
            ${canDelete ? `<button class="btn btn-ghost btn-xs btn-danger-ghost" data-del-course="${c.id}" data-name="${esc(c.name)}"><i class="fa-solid fa-trash" aria-hidden="true"></i> Eliminar</button>` : ''}</td>
        </tr>`).join('')}</tbody></table></div>`;
      box.querySelectorAll('[data-edit-course]').forEach(b => b.addEventListener('click', () => editCourse(b.dataset.editCourse, canDelete)));
      box.querySelectorAll('[data-del-course]').forEach(b => b.addEventListener('click', async () => {
        const cid = b.dataset.delCourse, name = b.dataset.name;
        try {
          const impact = await api(`/admin/courses/${cid}/deletion-impact`);
          const done = await confirmDanger({
            title: `Eliminar el curso ${name}`,
            what: `el curso <strong>${esc(name)}</strong> y <strong>todos sus grupos</strong>`,
            impact,
            expect: name,
            expectLabel: 'el nombre del curso',
            note: 'Si solo quieres retirarlo de la web sin afectar grupos, cámbialo a Borrador o Archivado.',
            run: body => api(`/admin/courses/${cid}/delete`, { method: 'POST', body })
          });
          if (!done) return;
          $('#course-edit').innerHTML = '';
          loadCourses(canDelete); if (typeof loadGroups === 'function') loadGroups();
        } catch (err) { alert(err.message); }
      }));
    } catch (err) { box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  /** Fila del editor de facilidades de pago. */
  function planRow(p = {}) {
    const deposit = p.depositCents != null;
    return `<div class="plan-row" data-plan>
      <select class="input-sm" data-plan-kind aria-label="Tipo de facilidad">
        <option value="cuotas" ${deposit ? '' : 'selected'}>Cuotas</option>
        <option value="reserva" ${deposit ? 'selected' : ''}>Reserva + cuotas</option></select>
      <label class="plan-deposit" ${deposit ? '' : 'hidden'}>Reserva S/ <input class="input-sm" data-plan-deposit inputmode="decimal" value="${fmtSoles(p.depositCents)}"></label>
      <label><input class="input-sm plan-n" data-plan-n type="number" min="1" max="12" value="${p.n || 2}"> cuotas de S/</label>
      <input class="input-sm" data-plan-amount inputmode="decimal" value="${fmtSoles(p.amountCents)}" aria-label="Monto de cada cuota">
      <span class="plan-sum muted small" data-plan-sum></span>
      <button class="link-btn" type="button" data-plan-remove aria-label="Quitar facilidad">✕</button>
    </div>`;
  }

  async function editCourse(id, canDelete) {
    const holder = $('#course-edit');
    holder.innerHTML = '<p class="muted">Cargando…</p>';
    try {
      const opts = await loadCourseOptions();
      const isNew = !id;
      const c = isNew
        ? { name: '', line: 'PROGRAM', area: 'programacion', level: null, tool: '', icon: 'fa-solid fa-book', tag: '', summary: '', description: '', objective: '', audience: '',
            requirements: [], modules: [], totalHours: 32, durationLabel: '8 semanas', sessions: 16, sessionHours: 2, perWeek: 2,
            priceCents: 0, regularPriceCents: null, discountLabel: '', paymentPlans: [], status: 'DRAFT', sortOrder: 100, image: null }
        : await api(`/admin/courses/${id}`);
      const R = opts.imageRules;
      const opt = (obj, cur) => Object.entries(obj).map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
      const num = v => (v == null ? '' : v);

      holder.innerHTML = `
        <form id="course-form" class="form-grid group-detail course-form" novalidate>
          <div class="panel-card-head full"><h3>${isNew ? 'Nuevo curso' : `Editar: ${esc(c.name)}`}</h3>
            <span>${!isNew && c.status === 'PUBLISHED' ? `<a class="btn btn-ghost btn-xs" href="../programa.html?c=${esc(c.slug)}" target="_blank" rel="noopener">Ver en la web</a> ` : ''}<button class="btn btn-ghost btn-xs" type="button" id="close-course">Cerrar</button></span></div>

          <h4 class="full form-section">Identidad</h4>
          <div class="field full"><label for="cf-name">Nombre del curso *</label><input id="cf-name" name="name" value="${esc(c.name)}" minlength="2" maxlength="80" required></div>
          <div class="field"><label for="cf-line">Línea</label><select id="cf-line" name="line">${opt({ PROGRAM: 'Programas', KIDS_TEENS: 'Kids & Teens' }, c.line)}</select></div>
          <div class="field"><label for="cf-area">Área</label><select id="cf-area" name="area">${opt(COURSE_AREA_LABEL, c.area)}</select></div>
          <div class="field"><label for="cf-level">Nivel <span class="muted">(Kids &amp; Teens)</span></label><input id="cf-level" name="level" type="number" min="1" max="10" value="${num(c.level)}"></div>
          <div class="field"><label for="cf-tool">Herramienta <span class="muted">(ej. Scratch)</span></label><input id="cf-tool" name="tool" maxlength="60" value="${esc(c.tool || '')}"></div>
          <div class="field"><label for="cf-icon">Ícono <span class="muted">(si no hay imagen)</span> <i id="cf-icon-preview" class="${esc(c.icon)}" aria-hidden="true"></i></label><select id="cf-icon" name="icon">${opt(opts.icons, c.icon)}</select></div>
          <div class="field"><label for="cf-tag">Etiqueta <span class="muted">(ej. Kids &amp; Teens · Nivel 1)</span></label><input id="cf-tag" name="tag" maxlength="60" value="${esc(c.tag || '')}"></div>

          <h4 class="full form-section">Contenido</h4>
          <div class="field full"><label for="cf-summary">Resumen * <span class="muted">(se ve en la tarjeta; 10 a 400 caracteres)</span></label><textarea id="cf-summary" name="summary" minlength="10" maxlength="400" required>${esc(c.summary)}</textarea></div>
          <div class="field full"><label for="cf-desc">Descripción <span class="muted">(opcional; párrafos separados por una línea en blanco)</span></label><textarea id="cf-desc" name="description" maxlength="4000" rows="4">${esc(c.description || '')}</textarea></div>
          <div class="field full"><label for="cf-obj">Objetivo</label><textarea id="cf-obj" name="objective" maxlength="1000">${esc(c.objective || '')}</textarea></div>
          <div class="field full"><label for="cf-aud">¿A quién va dirigido?</label><textarea id="cf-aud" name="audience" maxlength="1000">${esc(c.audience || '')}</textarea></div>
          <div class="field full"><label for="cf-req">Requisitos <span class="muted">(uno por línea)</span></label><textarea id="cf-req" name="requirements">${esc((c.requirements || []).join('\n'))}</textarea></div>
          <div class="field full"><label for="cf-mod">Temario <span class="muted">(un módulo por línea, en orden)</span></label><textarea id="cf-mod" name="modules" rows="7">${esc((c.modules || []).map(m => m.title || m).join('\n'))}</textarea></div>

          <h4 class="full form-section">Duración <span class="muted small">— lo que dejes vacío se ve como “Por confirmar”</span></h4>
          <div class="field"><label for="cf-hours">Horas totales *</label><input id="cf-hours" name="totalHours" type="number" min="1" max="500" value="${num(c.totalHours)}" required></div>
          <div class="field"><label for="cf-dur">Duración <span class="muted">(ej. 8 semanas, 2.5 meses)</span></label><input id="cf-dur" name="durationLabel" maxlength="40" value="${esc(c.durationLabel || '')}"></div>
          <div class="field"><label for="cf-sess">Número de sesiones</label><input id="cf-sess" name="sessions" type="number" min="1" max="200" value="${num(c.sessions)}"></div>
          <div class="field"><label for="cf-sessh">Horas por sesión</label><input id="cf-sessh" name="sessionHours" type="number" min="0.5" max="12" step="0.5" value="${num(c.sessionHours)}"></div>
          <div class="field"><label for="cf-week">Sesiones por semana</label><input id="cf-week" name="perWeek" type="number" min="1" max="7" value="${num(c.perWeek)}"></div>

          <h4 class="full form-section">Precio y facilidades de pago</h4>
          <div class="field"><label for="cf-price">Precio a pagar (S/) *</label><input id="cf-price" name="price" inputmode="decimal" value="${fmtSoles(c.priceCents)}" required></div>
          <div class="field"><label for="cf-regular">Precio regular (S/) <span class="muted">(si hay descuento)</span></label><input id="cf-regular" name="regular" inputmode="decimal" value="${fmtSoles(c.regularPriceCents)}"></div>
          <div class="field"><label for="cf-disc">Descuento % <span class="muted">(vacío = se calcula)</span></label><input id="cf-disc" name="discountLabel" inputmode="decimal" maxlength="5" value="${esc(c.discountLabel || '')}" placeholder=""><small class="muted" id="cf-disc-hint"></small></div>
          <div class="field full"><label>Facilidades <span class="muted">(además del pago completo; cada una debe sumar el precio a pagar)</span></label>
            <div id="plans">${(c.paymentPlans || []).map(planRow).join('')}</div>
            <button class="btn btn-ghost btn-xs" type="button" id="add-plan"><i class="fa-solid fa-plus" aria-hidden="true"></i> Agregar facilidad</button></div>

          <h4 class="full form-section">Publicación</h4>
          <div class="field"><label for="cf-status">Estado</label><select id="cf-status" name="status">${Object.entries(COURSE_STATUS).map(([v, [l]]) => `<option value="${v}" ${v === c.status ? 'selected' : ''}>${l}${v === 'PUBLISHED' ? ' (visible en la web)' : ''}</option>`).join('')}</select></div>
          <div class="field"><label for="cf-order">Orden en el catálogo <span class="muted">(menor = primero)</span></label><input id="cf-order" name="sortOrder" type="number" min="0" max="10000" value="${num(c.sortOrder)}"></div>
          <p class="full muted small">El precio nuevo aplica solo a matrículas nuevas; las existentes conservan el suyo.</p>
          <div class="full"><button class="btn btn-primary" type="submit">${isNew ? 'Crear curso' : 'Guardar cambios'}</button></div>
          <div class="alert full" id="course-msg" hidden></div>
        </form>

        ${isNew ? '<p class="muted small">Podrás subir la imagen después de crear el curso.</p>' : `
        <section class="panel-card course-image-card" id="course-image">
          <h3><i class="fa-solid fa-image" aria-hidden="true"></i> Imagen del curso</h3>
          <div class="course-image-layout">
            <div class="course-image-preview" id="ci-preview">${c.image
              ? `<img src="${esc(imgSrc(c.image.url))}" alt="${esc(c.image.alt || '')}">`
              : '<span class="muted small">Sin imagen: la web muestra el ícono del curso.</span>'}</div>
            <div>
              <ul class="image-rules small">
                <li><strong>Formato:</strong> JPG, PNG o WebP</li>
                <li><strong>Tamaño recomendado:</strong> ${esc(R.recommended)}, horizontal</li>
                <li><strong>Mínimo:</strong> ${R.minWidth} × ${R.minHeight} px · <strong>Peso máximo:</strong> 2 MB</li>
                <li>Se recorta al centro para encajar en 16:9: deja el motivo principal al medio y evita texto en los bordes.</li>
              </ul>
              ${c.image ? `<p class="muted small">Actual: ${c.image.width} × ${c.image.height} px · ${(c.image.size / 1024).toFixed(0)} KB · ${esc(c.image.mime.replace('image/', '').toUpperCase())}</p>` : ''}
              <form id="ci-form" class="form-grid" novalidate>
                <div class="field full"><label for="ci-file">Archivo</label><input id="ci-file" name="image" type="file" accept="image/jpeg,image/png,image/webp" required><small class="muted" id="ci-info"></small></div>
                <div class="field full"><label for="ci-alt">Descripción de la imagen <span class="muted">(accesibilidad; ej. “Niños programando en Scratch”)</span></label><input id="ci-alt" name="alt" maxlength="160" value="${esc(c.image?.alt || '')}"></div>
                <div class="full"><button class="btn btn-primary btn-sm" type="submit">Subir imagen</button>
                  ${c.image ? '<button class="btn btn-ghost btn-sm btn-danger-ghost" type="button" id="ci-remove">Quitar imagen</button>' : ''}</div>
                <div class="alert full" id="ci-msg" hidden></div>
              </form>
            </div>
          </div>
        </section>`}`;

      const f = $('#course-form');
      $('#close-course').addEventListener('click', () => { holder.innerHTML = ''; });
      $('#cf-icon').addEventListener('change', e => { $('#cf-icon-preview').className = e.target.value; });

      // Facilidades: alta/baja de filas y verificación de la suma en vivo.
      const plansBox = $('#plans');
      const refreshPlans = () => {
        const price = toCents(f.price.value.trim()) ?? 0;
        plansBox.querySelectorAll('[data-plan]').forEach(row => {
          const reserva = row.querySelector('[data-plan-kind]').value === 'reserva';
          row.querySelector('.plan-deposit').hidden = !reserva;
          const dep = reserva ? (toCents(row.querySelector('[data-plan-deposit]').value.trim()) ?? 0) : 0;
          const total = dep + Number(row.querySelector('[data-plan-n]').value || 0) * (toCents(row.querySelector('[data-plan-amount]').value.trim()) ?? 0);
          const ok = total === price && price > 0;
          const sum = row.querySelector('[data-plan-sum]');
          sum.textContent = `Suma ${soles(total)} ${ok ? '✓' : `≠ ${soles(price)}`}`;
          sum.className = `plan-sum small ${ok ? 'text-success' : 'text-danger'}`;
        });
        const reg = toCents(f.regular.value.trim());
        $('#cf-disc-hint').textContent = reg && price && reg > price && !f.discountLabel.value.trim()
          ? `Se mostrará ${Math.round((1 - price / reg) * 100)}% de descuento` : '';
      };
      $('#add-plan').addEventListener('click', () => { plansBox.insertAdjacentHTML('beforeend', planRow({ n: 2 })); refreshPlans(); });
      plansBox.addEventListener('click', e => { if (e.target.closest('[data-plan-remove]')) { e.target.closest('[data-plan]').remove(); refreshPlans(); } });
      plansBox.addEventListener('input', refreshPlans);
      plansBox.addEventListener('change', refreshPlans);
      [f.price, f.regular, f.discountLabel].forEach(i => i.addEventListener('input', refreshPlans));
      refreshPlans();

      f.addEventListener('submit', async e => {
        e.preventDefault();
        if (!f.reportValidity()) return;
        const msg = $('#course-msg');
        const priceCents = toCents(f.price.value.trim());
        if (priceCents === undefined) return showMsg(msg, 'danger', 'Precio a pagar inválido.');
        const regularRaw = f.regular.value.trim();
        const regularPriceCents = regularRaw ? toCents(regularRaw) : null;
        if (regularRaw && regularPriceCents === undefined) return showMsg(msg, 'danger', 'Precio regular inválido.');
        const plans = [...plansBox.querySelectorAll('[data-plan]')].map(row => {
          const reserva = row.querySelector('[data-plan-kind]').value === 'reserva';
          return {
            n: Number(row.querySelector('[data-plan-n]').value),
            amountCents: toCents(row.querySelector('[data-plan-amount]').value.trim()),
            ...(reserva ? { depositCents: toCents(row.querySelector('[data-plan-deposit]').value.trim()) } : {})
          };
        });
        if (plans.some(p => !p.n || !p.amountCents || ('depositCents' in p && !p.depositCents))) return showMsg(msg, 'danger', 'Completa todos los montos de las facilidades.');
        const lines = v => v.split('\n').map(s => s.trim()).filter(Boolean);
        const optNum = v => (v.trim() === '' ? null : Number(v));
        const body = {
          name: f.name.value.trim(), line: f.line.value, area: f.area.value, level: optNum(f.level.value), tool: f.tool.value.trim() || null,
          icon: f.icon.value, tag: f.tag.value.trim() || null,
          summary: f.summary.value.trim(), description: f.description.value.trim() || null, objective: f.objective.value.trim() || null,
          audience: f.audience.value.trim() || null, requirements: lines(f.requirements.value), modules: lines(f.modules.value),
          totalHours: Number(f.totalHours.value), durationLabel: f.durationLabel.value.trim() || null,
          sessions: optNum(f.sessions.value), sessionHours: optNum(f.sessionHours.value), perWeek: optNum(f.perWeek.value),
          priceCents, regularPriceCents, discountLabel: f.discountLabel.value.trim() || null, paymentPlans: plans,
          status: f.status.value, sortOrder: Number(f.sortOrder.value || 100)
        };
        setBusy(f, true);
        try {
          const saved = isNew
            ? await api('/admin/courses', { method: 'POST', body })
            : await api(`/admin/courses/${id}`, { method: 'PATCH', body });
          loadCourses(canDelete);
          if (isNew) { await editCourse(saved.id, canDelete); showMsg($('#course-msg'), 'success', 'Curso creado. Ahora puedes subir su imagen.'); return; }
          showMsg(msg, 'success', saved.status === 'PUBLISHED' ? 'Cambios guardados y publicados en la web.' : 'Cambios guardados (el curso no está publicado).');
        } catch (err) { showMsg(msg, 'danger', esc(err.message)); }
        finally { setBusy(f, false); }
      });

      // Imagen: validación en el navegador (formato, peso, medidas) antes de subir.
      const ci = $('#ci-form');
      if (ci) {
        const file = $('#ci-file'), info = $('#ci-info');
        let dims = null;
        file.addEventListener('change', () => {
          dims = null; info.textContent = '';
          const fl = file.files[0];
          if (!fl) return;
          // Vista previa como data: URL (la CSP del campus permite img-src 'self' data:, no blob:).
          const reader = new FileReader();
          reader.onerror = () => { info.textContent = 'No se pudo mostrar la vista previa; al subirla, el servidor la revisará.'; info.className = 'small muted'; };
          reader.onload = () => {
          const url = reader.result;
          const im = new Image();
          im.onload = () => {
            dims = { w: im.naturalWidth, h: im.naturalHeight };
            const ratio = dims.w / dims.h;
            const issues = [];
            if (!R.formats.includes(fl.type)) issues.push('formato no admitido');
            if (fl.size > R.maxBytes) issues.push(`pesa ${(fl.size / 1024 / 1024).toFixed(1)} MB (máx. 2 MB)`);
            if (dims.w < R.minWidth || dims.h < R.minHeight) issues.push(`es menor que ${R.minWidth} × ${R.minHeight} px`);
            if (ratio < R.minRatio || ratio > R.maxRatio) issues.push('no es horizontal 16:9');
            info.textContent = `${dims.w} × ${dims.h} px · ${(fl.size / 1024).toFixed(0)} KB${issues.length ? ` — ${issues.join(', ')}` : ' — ✓ lista para subir'}`;
            info.className = issues.length ? 'small text-danger' : 'small text-success';
            $('#ci-preview').innerHTML = `<img src="${url}" alt="">`;
          };
          // Si el navegador no puede mostrarla, no se bloquea: el servidor la valida al subir.
          im.onerror = () => { info.textContent = `${(fl.size / 1024).toFixed(0)} KB — no se pudo mostrar la vista previa; al subirla, el servidor la revisará.`; info.className = 'small muted'; };
          im.src = url;
          };
          reader.readAsDataURL(fl);
        });
        ci.addEventListener('submit', async e => {
          e.preventDefault();
          const m = $('#ci-msg');
          const fl = file.files[0];
          if (!fl) return showMsg(m, 'danger', 'Elige una imagen.');
          if (info.classList.contains('text-danger')) return showMsg(m, 'danger', 'Revisa la imagen: ' + esc(info.textContent));
          const fd = new FormData();
          fd.append('image', fl);
          fd.append('alt', $('#ci-alt').value.trim());
          setBusy(ci, true);
          try {
            await api(`/admin/courses/${id}/image`, { method: 'PUT', body: fd });
            await editCourse(id, canDelete);
            loadCourses(canDelete);
            showMsg($('#ci-msg'), 'success', 'Imagen guardada.');
          } catch (err) { showMsg(m, 'danger', esc(err.message)); }
          finally { setBusy(ci, false); }
        });
        const rm = $('#ci-remove');
        if (rm) rm.addEventListener('click', async () => {
          if (!confirm('¿Quitar la imagen? La web volverá a mostrar el ícono del curso.')) return;
          try { await api(`/admin/courses/${id}/image`, { method: 'DELETE' }); await editCourse(id, canDelete); loadCourses(canDelete); }
          catch (err) { showMsg($('#ci-msg'), 'danger', esc(err.message)); }
        });
      }
      holder.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { holder.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`; }
  }

  /* ----- Formas de ingreso (vincular Google / Microsoft) ----- */
  async function renderLoginMethods(body, inside = false) {
    const holder = document.createElement('section');
    holder.className = 'panel-card';
    if (inside) body.appendChild(holder); else body.after(holder);
    let methods, enabled;
    try {
      [methods, enabled] = await Promise.all([api('/auth/login-methods'), api('/auth/providers')]);
    } catch { holder.remove(); return; }

    const linked = new Set(methods.identities.map(i => i.provider.toLowerCase()));
    const row = (icon, label, detail, action) => `
      <li class="method-row"><span><i class="${icon}" aria-hidden="true"></i> <strong>${label}</strong>
        <span class="muted">${detail}</span></span>${action}</li>`;

    const rows = [row('fa-solid fa-envelope', 'Correo y contraseña', methods.password ? 'Configurado' : 'No configurado', '')];
    ['google', 'microsoft'].forEach(p => {
      const icon = `fa-brands fa-${p}`;
      if (linked.has(p)) {
        const id = methods.identities.find(i => i.provider.toLowerCase() === p);
        rows.push(row(icon, PROVIDER_LABEL[p], `Vinculado${id.providerEmail ? ' · ' + esc(id.providerEmail) : ''}`, '<span class="status-pill st-success">Activo</span>'));
      } else if (enabled[p]) {
        rows.push(row(icon, PROVIDER_LABEL[p], 'No vinculado', `<a class="btn btn-ghost btn-xs" href="${oidcUrl(p, 'link')}">Vincular</a>`));
      }
    });

    holder.innerHTML = `<h2><i class="fa-solid fa-key" aria-hidden="true"></i> Formas de ingreso</h2><ul class="method-list">${rows.join('')}</ul>`;
  }

  /* ----- Usuario pendiente: solicitar perfil ----- */
  async function renderPending(body) {
    let requests = [];
    try { requests = await api('/account-requests/mine'); } catch { /* ignore */ }
    const pending = requests.find(r => r.status === 'PENDING');
    const lastRejected = requests.find(r => r.status === 'REJECTED');

    if (pending) {
      body.innerHTML = `<div id="claim-holder"></div><section class="panel-card"><h2><i class="fa-solid fa-hourglass-half"></i> Solicitud en revisión</h2>
        <p class="muted">Pediste acceso como <strong>${ROLE_LABEL[pending.requestedRole]}</strong> el ${fmtDate(pending.createdAt)}.
        Te avisaremos por correo cuando sea aprobada.</p></section>
        ${pending.requestedRole === 'STUDENT' ? '<section class="panel-card" id="my-guardians"></section>' : ''}`;
      renderClaims($('#claim-holder'));
      if (pending.requestedRole === 'STUDENT') await renderMyGuardians($('#my-guardians'));
      return;
    }

    body.innerHTML = `
      <div id="claim-holder"></div>
      <section class="panel-card">
        <h2><i class="fa-solid fa-id-card" aria-hidden="true"></i> Completa tu solicitud</h2>
        ${lastRejected ? `<div class="alert alert-warning"><i class="fa-solid fa-triangle-exclamation"></i><p>Tu solicitud anterior fue rechazada.${lastRejected.reviewNotes ? ' Motivo: ' + esc(lastRejected.reviewNotes) : ''}</p></div>` : ''}
        <p class="muted" style="margin-bottom:1.25rem">Indica cómo usarás el campus. Un administrador revisará tu solicitud y te asignará el rol que corresponda.</p>
        <form id="request-form" class="form-grid" novalidate>
          <div class="field"><label for="rq-role">Me registro como</label>
            <select id="rq-role" name="role" required>
              <option value="STUDENT">Alumno</option>
              <option value="GUARDIAN">Apoderado (padre, madre o tutor)</option>
              <option value="TEACHER">Docente</option>
            </select></div>
          <div class="field"><label for="rq-phone">Celular</label><input id="rq-phone" name="phone" type="tel" pattern="[0-9 +]{9,15}" required></div>
          <div class="field" data-for="STUDENT"><label for="rq-birth">Fecha de nacimiento</label><input id="rq-birth" name="birthDate" type="date" required></div>
          <div class="field full" id="rq-guardian" hidden><label for="rq-gmail">Correo de tu apoderado <span class="muted">(eres menor de edad)</span></label>
            <input id="rq-gmail" name="guardianEmail" type="email" placeholder="Tu apoderado debe tener cuenta de Apoderado en el campus">
            <span class="muted small">Si aún no tiene cuenta, puedes agregarlo después desde tu panel.</span></div>
          <div class="field" data-for="GUARDIAN" hidden><label for="rq-doctype">Tipo de documento</label>
            <select id="rq-doctype" name="documentType"><option value="DNI">DNI</option><option value="CE">Carné de extranjería</option><option value="PASAPORTE">Pasaporte</option></select></div>
          <div class="field" data-for="GUARDIAN" hidden><label for="rq-docnum">Número de documento</label><input id="rq-docnum" name="documentNumber" maxlength="20"></div>
          <div class="full"><button class="btn btn-primary" type="submit">Enviar solicitud</button></div>
          <div class="alert full" id="rq-msg" hidden></div>
        </form>
      </section>`;

    renderClaims($('#claim-holder'));
    const f = $('#request-form');
    const sync = () => {
      const role = f.role.value;
      f.querySelectorAll('[data-for]').forEach(el => {
        const on = el.dataset.for === role;
        el.hidden = !on;
        el.querySelectorAll('input,select').forEach(i => { i.required = on && i.name !== 'documentType'; });
      });
      $('#rq-guardian').hidden = !(role === 'STUDENT' && isMinorDate(f.birthDate.value));
    };
    f.role.addEventListener('change', sync);
    f.birthDate.addEventListener('change', sync);
    sync();

    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (!f.reportValidity()) return;
      const role = f.role.value;
      const payload = { role, phone: f.phone.value.trim() };
      if (role === 'STUDENT') payload.birthDate = f.birthDate.value;
      if (role === 'GUARDIAN') { payload.documentType = f.documentType.value; payload.documentNumber = f.documentNumber.value.trim(); }
      setBusy(f, true);
      try {
        await api('/account-requests', { method: 'POST', body: payload });
        const gmail = role === 'STUDENT' && !$('#rq-guardian').hidden && f.guardianEmail.value.trim();
        let warn = null;
        if (gmail) {
          try { await api('/me/guardians', { method: 'POST', body: { email: gmail } }); }
          catch (err) { warn = err.message; }
        }
        await renderPending(body);
        if (warn) {
          const holder = $('#my-guardians');
          if (holder) holder.insertAdjacentHTML('afterbegin', `<div class="alert alert-warning"><i class="fa-solid fa-triangle-exclamation"></i><p>Tu solicitud se envió, pero no pudimos agregar a tu apoderado: ${esc(warn)}</p></div>`);
        }
      } catch (err) {
        showMsg($('#rq-msg'), 'danger', esc(err.message));
        setBusy(f, false);
      }
    });
  }

  /* ----- Administrador ----- */
  function adminRequestsBlock() {
    return {
      html: `
        <section class="panel-card">
          <div class="panel-card-head">
            <h2><i class="fa-solid fa-user-check" aria-hidden="true"></i> Solicitudes de cuenta</h2>
            <button class="btn btn-ghost btn-sm" data-reload="requests"><i class="fa-solid fa-rotate"></i> Actualizar</button>
          </div>
          <div id="requests-box"><p class="muted">Cargando…</p></div>
        </section>`,
      init() {
        loadRequests();
        $('[data-reload="requests"]').addEventListener('click', loadRequests);
      }
    };
  }

  function usersBlock() {
    return {
      html: `
        <section class="panel-card">
          <div class="panel-card-head">
            <h2><i class="fa-solid fa-users" aria-hidden="true"></i> Usuarios</h2>
            <input type="search" id="users-q" class="input-sm" placeholder="Buscar por nombre o correo" aria-label="Buscar usuarios">
          </div>
          <div id="users-box"><p class="muted">Cargando…</p></div>
        </section>`,
      init() {
        loadUsers();
        let t;
        $('#users-q').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => loadUsers(e.target.value), 300); });
      }
    };
  }

  async function loadRequests() {
    const box = $('#requests-box');
    if (!box) return;
    try {
      const list = await api('/admin/account-requests?status=PENDING');
      if (!list.length) { box.innerHTML = '<p class="muted">No hay solicitudes pendientes.</p>'; return; }
      box.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th>Nombre</th><th>Correo</th><th>Rol a asignar</th><th>Datos</th><th>Fecha</th><th></th></tr></thead>
        <tbody>${list.map(r => {
          const u = r.user;
          const birth = u.studentProfile && u.studentProfile.birthDate;
          const extra = r.requestedRole === 'STUDENT' && birth
            ? `Nac.: ${fmtDate(birth)}${isMinorDate(birth.slice(0, 10)) ? ' <span class="badge">Menor</span> <span class="muted">(se aprueba con el vínculo del apoderado)</span>' : ''}`
            : r.requestedRole === 'GUARDIAN' && u.guardianProfile && u.guardianProfile.documentNumber
              ? `${esc(u.guardianProfile.documentType)} ${esc(u.guardianProfile.documentNumber)}` : '';
          return `<tr>
            <td>${esc(u.fullName)}</td><td>${esc(u.email || u.username)}</td>
            <td><select class="input-sm role-select" data-role-for="${r.id}" aria-label="Rol a asignar">
              ${Object.entries(ROLE_LABEL).map(([v, l]) => `<option value="${v}" ${v === r.requestedRole ? 'selected' : ''}>${l}${v === r.requestedRole ? ' (pedido)' : ''}</option>`).join('')}
            </select></td>
            <td class="muted">${esc(u.phone || '')}${extra ? '<br>' + extra : ''}</td>
            <td class="muted">${fmtDate(r.createdAt)}</td>
            <td class="actions">
              <button class="btn btn-primary btn-xs" data-approve="${r.id}">Aprobar</button>
              <button class="btn btn-ghost btn-xs" data-reject="${r.id}">Rechazar</button>
            </td></tr>`;
        }).join('')}</tbody></table></div>`;

      box.querySelectorAll('[data-approve]').forEach(b => b.addEventListener('click', () => {
        const role = box.querySelector(`[data-role-for="${b.dataset.approve}"]`).value;
        if (role === 'ADMIN' && !confirm('¿Aprobar esta cuenta como ADMINISTRADOR? Tendrá acceso total al campus.')) return;
        review(b.dataset.approve, 'approve', undefined, role);
      }));
      box.querySelectorAll('[data-reject]').forEach(b => b.addEventListener('click', () => {
        const notes = prompt('Motivo del rechazo (se enviará al usuario):');
        if (notes !== null) review(b.dataset.reject, 'reject', notes.trim());
      }));
    } catch (err) {
      box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`;
    }
  }

  async function review(id, action, notes, role) {
    try {
      const body = {};
      if (notes) body.notes = notes;
      if (role) body.role = role;
      await api(`/admin/account-requests/${id}/${action}`, { method: 'POST', body });
      loadRequests();
      loadUsers(); loadLinks(); consoleRefresh();
    } catch (err) {
      alert(err.message);
    }
  }

  async function loadUsers(q) {
    const box = $('#users-box');
    if (!box) return;
    if (q === undefined) q = ($('#users-q') || {}).value || '';
    try {
      const list = await api(`/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`);
      if (!list.length) { box.innerHTML = '<p class="muted">Sin resultados.</p>'; return; }
      box.innerHTML = `<div class="table-wrap"><table class="table">
        <thead><tr><th>Nombre</th><th>Correo</th><th>Roles</th><th>Estado</th><th></th></tr></thead>
        <tbody>${list.map(u => {
          const [label, type] = STATUS_LABEL[u.status] || [u.status, 'info'];
          const action = (u.status === 'SUSPENDED'
            ? `<button class="btn btn-ghost btn-xs" data-reactivate="${u.id}">Reactivar</button>`
            : `<button class="btn btn-ghost btn-xs" data-suspend="${u.id}">Suspender</button>`)
            + ` <button class="btn btn-ghost btn-xs text-danger" data-del-user="${u.id}" data-email="${esc(u.email || u.username || u.fullName)}" data-unverified="${u.status === 'PENDING_VERIFICATION' ? '1' : ''}">Eliminar</button>`;
          const has = new Set(u.roles.map(r => r.role));
          const addable = Object.keys(ROLE_LABEL).filter(r => !has.has(r));
          return `<tr><td>${esc(u.fullName)}</td><td>${esc(u.email || u.username)}</td>
            <td><span class="role-chips">${u.roles.map(r => `<span class="badge">${ROLE_LABEL[r.role]}${u.roles.length > 1 ? ` <button class="link-btn" data-rm-role="${u.id}|${r.role}" aria-label="Quitar rol ${ROLE_LABEL[r.role]}">✕</button>` : ''}</span>`).join(' ') || '<span class="muted">—</span>'}
              ${u.status === 'ACTIVE' && addable.length ? `<select class="input-sm role-add" data-add-role="${u.id}" aria-label="Agregar rol"><option value="">+ Rol</option>${addable.map(r => `<option value="${r}">${ROLE_LABEL[r]}</option>`).join('')}</select>` : ''}</span></td>
            <td><span class="status-pill st-${type}">${label}</span></td><td class="actions">${action}</td></tr>`;
        }).join('')}</tbody></table></div>
        <p class="muted small">Con <strong>+ Rol</strong> das un rol (incluido Administrador); con ✕ lo quitas. Siempre queda al menos un rol y al menos un administrador activo.
        <strong>Suspender</strong> bloquea el acceso y se puede revertir; <strong>Eliminar</strong> es definitivo (las cuentas con historial lo conservan).</p>`;

      const changeRole = async (userId, role, add) => {
        const label = ROLE_LABEL[role];
        if (role === 'ADMIN' && add && !confirm('¿Dar el rol de ADMINISTRADOR? Tendrá acceso total al campus.')) return false;
        const reason = prompt(`${add ? 'Motivo para dar' : 'Motivo para quitar'} el rol de ${label}:`);
        if (!reason || reason.trim().length < 3) return false;
        try {
          await api(`/admin/users/${userId}/roles${add ? '' : '/remove'}`, { method: 'POST', body: { role, reason: reason.trim() } });
          return true;
        } catch (err) { alert(err.message); return false; }
      };
      box.querySelectorAll('[data-add-role]').forEach(s => s.addEventListener('change', async () => {
        if (s.value) await changeRole(s.dataset.addRole, s.value, true);
        loadUsers($('#users-q').value);
      }));
      box.querySelectorAll('[data-rm-role]').forEach(b => b.addEventListener('click', async () => {
        const [userId, role] = b.dataset.rmRole.split('|');
        if (await changeRole(userId, role, false)) loadUsers($('#users-q').value);
      }));

      const act = async (id, kind) => {
        const reason = prompt(kind === 'suspend' ? 'Motivo de la suspensión:' : 'Motivo de la reactivación:');
        if (!reason || reason.trim().length < 3) return;
        try {
          await api(`/admin/users/${id}/${kind}`, { method: 'POST', body: { reason: reason.trim() } });
          loadUsers($('#users-q').value);
        } catch (err) { alert(err.message); }
      };
      box.querySelectorAll('[data-suspend]').forEach(b => b.addEventListener('click', () => act(b.dataset.suspend, 'suspend')));
      box.querySelectorAll('[data-reactivate]').forEach(b => b.addEventListener('click', () => act(b.dataset.reactivate, 'reactivate')));
      // Eliminar (solo administradores). Sin verificar: se borra del todo. Usada: se quita el acceso
      // y los datos de ingreso, pero se conserva el historial (matrículas, pagos, asistencia).
      box.querySelectorAll('[data-del-user]').forEach(b => b.addEventListener('click', async () => {
        const who = b.dataset.email;
        const detail = b.dataset.unverified
          ? 'Nunca verificó su correo: se borrará por completo.'
          : 'Perderá el acceso de inmediato. Se borran su correo, contraseña y accesos con Google/Microsoft; se conservan su nombre y su historial (matrículas, pagos, asistencia).';
        if (!confirm(`¿Eliminar la cuenta ${who}?

${detail}

No se puede deshacer. El correo quedará libre para registrarse otra vez.`)) return;
        const reason = prompt('Motivo de la eliminación:');
        if (!reason || reason.trim().length < 3) return;
        try {
          await api(`/admin/users/${b.dataset.delUser}/delete`, { method: 'POST', body: { reason: reason.trim() } });
          loadUsers($('#users-q').value);
          consoleRefresh();
        } catch (err) { alert(err.message); }
      }));
    } catch (err) {
      box.innerHTML = `<p class="text-danger">${esc(err.message)}</p>`;
    }
  }

  const inits = { login: initLogin, verificar: initVerify, restablecer: initReset, panel: initPanel };
  if (inits[page]) inits[page]();
})();
