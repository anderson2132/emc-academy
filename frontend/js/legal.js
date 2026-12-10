/* =========================================================
   EMC Academy — Datos del proveedor en las páginas legales
   (razón social, RUC, domicilio y correo vienen de la API: un solo lugar para editarlos).
========================================================= */
window.EMC_LEGAL = (function () {
  const host = location.hostname;
  const API = ['localhost', '127.0.0.1'].includes(host) ? `http://${host}:3000` : '';
  const set = (sel, fn) => document.querySelectorAll(sel).forEach(fn);
  return fetch(`${API}/complaints/info`, { credentials: 'omit' })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then(info => {
      const p = info.provider;
      set('[data-prov="name"]', el => { el.textContent = p.businessName || p.tradeName; });
      set('[data-prov="ruc"]', el => { el.textContent = p.ruc || 'Por confirmar'; });
      set('[data-prov-ruc]', el => { el.textContent = p.ruc ? ` (RUC ${p.ruc})` : ''; });
      set('[data-prov="address"]', el => { el.textContent = p.address || 'Por confirmar'; });
      set('[data-prov="email"]', el => { el.textContent = p.email; });
      set('[data-prov="email-link"]', el => { el.href = `mailto:${p.email}`; });
      return info;
    })
    .catch(err => { console.warn('Datos del proveedor no disponibles:', err.message); return null; });
})();
