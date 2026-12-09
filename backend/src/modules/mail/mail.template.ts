/**
 * Plantilla HTML de los correos de EMC Academy, generada a partir del texto plano:
 * - cada párrafo (separado por línea en blanco) es un <p>; los saltos simples son <br>;
 * - una línea que es solo un enlace se convierte en botón; otros enlaces quedan clicables.
 * Estilos en línea (los clientes de correo ignoran <style>). Colores de la marca (EMC INNOVATE).
 */
const BRAND = {
  navy: '#0b1b3a',
  blue: '#1f6feb',
  text: '#1d2433',
  muted: '#5b6477',
  bg: '#f2f5fa',
};

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const URL_RE = /https?:\/\/[^\s<>"']+/g;

function linkify(escaped: string): string {
  return escaped.replace(URL_RE, (url) => `<a href="${url}" style="color:${BRAND.blue};word-break:break-all">${url}</a>`);
}

function button(url: string): string {
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 16px"><tr>` +
    `<td style="border-radius:999px;background:${BRAND.blue}">` +
    `<a href="${url}" style="display:inline-block;padding:12px 24px;color:#ffffff;font-weight:600;text-decoration:none;border-radius:999px">Abrir enlace</a>` +
    `</td></tr></table>` +
    `<p style="margin:0 0 16px;font-size:12px;color:${BRAND.muted}">Si el botón no funciona, copia esta dirección:<br>${linkify(url)}</p>`
  );
}

export function renderEmailHtml(subject: string, text: string): string {
  const blocks = text.trim().split(/\n\s*\n/);
  const body = blocks
    .map((block) => {
      const trimmed = block.trim();
      if (/^https?:\/\/\S+$/.test(trimmed)) return button(escapeHtml(trimmed));
      const html = block
        .split('\n')
        .map((line) => linkify(escapeHtml(line)))
        .join('<br>');
      return `<p style="margin:0 0 16px;line-height:1.55">${html}</p>`;
    })
    .join('');

  return (
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>` +
    `<body style="margin:0;padding:24px 12px;background:${BRAND.bg};font-family:Inter,Segoe UI,Arial,sans-serif;color:${BRAND.text}">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">` +
    `<tr><td style="background:${BRAND.navy};padding:20px 28px;color:#ffffff;font-size:18px;font-weight:700;letter-spacing:.3px">EMC Academy</td></tr>` +
    `<tr><td style="padding:28px 28px 12px;font-size:15px">` +
    `<h1 style="margin:0 0 18px;font-size:20px;color:${BRAND.navy}">${escapeHtml(subject)}</h1>` +
    body +
    `</td></tr>` +
    `<tr><td style="padding:16px 28px 24px;font-size:12px;color:${BRAND.muted};border-top:1px solid #e6ebf3">` +
    `Este es un correo automático de EMC Academy; no respondas a esta dirección.<br>` +
    `<a href="https://www.emcacademy.pe" style="color:${BRAND.muted}">www.emcacademy.pe</a>` +
    `</td></tr></table></td></tr></table></body></html>`
  );
}

/** Para los registros: "ana.perez@gmail.com" → "an***@gmail.com" (dato personal; los logs se guardan 30 días). */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '***';
  return `${email.slice(0, Math.min(2, at))}***${email.slice(at)}`;
}
