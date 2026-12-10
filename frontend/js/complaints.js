/* =========================================================
   EMC Academy — Libro de Reclamaciones virtual
   Envía la hoja a la API (POST /complaints); la API la numera y manda copia por correo.
========================================================= */
(function () {
  const host = location.hostname;
  const API = ['localhost', '127.0.0.1'].includes(host) ? `http://${host}:3000` : '';
  const $ = s => document.querySelector(s);
  const form = $('#complaint-form');
  if (!form) return;

  // Datos del proveedor (mismo código que las páginas legales).
  const s = document.createElement('script');
  s.src = document.querySelector('script[src*="complaints.js"]').src.replace('complaints.js', 'legal.js');
  document.body.appendChild(s);

  $('#lr-date').textContent = new Date().toLocaleDateString('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: 'long', year: 'numeric' });

  // Sugerencias de cursos (del catálogo ya cargado por catalog.js).
  (window.EMC_CATALOG_READY || Promise.resolve()).then(() => {
    $('#lr-courses').innerHTML = (typeof COURSES !== 'undefined' ? COURSES : []).map(c => `<option value="${String(c.name).replace(/"/g, '&quot;')}"></option>`).join('');
  });

  const minor = $('#lr-minor');
  const guardianField = $('#lr-guardian-field');
  minor.addEventListener('change', () => {
    guardianField.hidden = !minor.checked;
    form.guardianName.required = minor.checked;
  });

  const showError = msg => { const el = $('#lr-error'); el.textContent = msg; el.hidden = false; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    $('#lr-error').hidden = true;
    if (!form.reportValidity()) return;
    const amountText = form.amount.value.trim().replace(',', '.');
    let amountCents;
    if (amountText) {
      if (!/^\d{1,6}(\.\d{1,2})?$/.test(amountText)) return showError('Monto inválido. Escribe solo números, por ejemplo 420 o 420.50.');
      amountCents = Math.round(Number(amountText) * 100);
    }
    const body = {
      kind: form.kind.value,
      fullName: form.fullName.value.trim(),
      documentType: form.documentType.value,
      documentNumber: form.documentNumber.value.trim(),
      address: form.address.value.trim(),
      phone: form.phone.value.trim(),
      email: form.email.value.trim(),
      isMinor: minor.checked,
      ...(minor.checked ? { guardianName: form.guardianName.value.trim() } : {}),
      itemType: form.itemType.value,
      itemDescription: form.itemDescription.value.trim(),
      ...(amountCents !== undefined ? { amountCents } : {}),
      detail: form.detail.value.trim(),
      request: form.request.value.trim(),
      truthful: form.truthful.checked
    };
    const btn = $('#lr-submit');
    btn.disabled = true; btn.textContent = 'Enviando…';
    try {
      const r = await fetch(`${API}/complaints`, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'omit', body: JSON.stringify(body) });
      const data = await r.json().catch(() => ({}));
      if (r.status === 429) throw new Error('Enviaste varias hojas en poco tiempo. Intenta de nuevo en una hora o escríbenos al correo indicado.');
      if (!r.ok) throw new Error(Array.isArray(data.message) ? data.message.join('. ') : (data.message || 'No se pudo enviar. Intenta de nuevo.'));
      $('#lr-code').textContent = data.code;
      $('#lr-sent-to').textContent = data.email;
      $('#lr-due').textContent = new Date(`${data.dueDate}T12:00:00-05:00`).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' });
      form.hidden = true;
      const done = $('#complaint-done');
      done.hidden = false; done.focus();
      done.scrollIntoView({ block: 'center' });
    } catch (err) {
      showError(err.message);
    } finally {
      btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Enviar hoja de reclamación';
    }
  });
})();
