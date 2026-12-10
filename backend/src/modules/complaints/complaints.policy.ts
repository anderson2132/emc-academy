/** Reglas puras del Libro de Reclamaciones (sin Nest ni BD, para poder probarlas). */

/** Fecha de hoy en Lima como YYYY-MM-DD. */
export function limaDay(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(d);
}

/**
 * Suma días hábiles (lunes a viernes) a un día YYYY-MM-DD. No descuenta feriados:
 * el plazo calculado nunca es más largo que el legal (queda del lado seguro).
 */
export function addBusinessDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d.toISOString().slice(0, 10);
}

/** Código visible de la hoja: año + correlativo de 6 dígitos (2026-000001). */
export function complaintCode(year: number, number: number): string {
  return `${year}-${String(number).padStart(6, '0')}`;
}

/** Texto plano de una hoja (correo al consumidor y aviso a EMC). */
export function complaintSummary(c: {
  code: string; kind: 'RECLAMO' | 'QUEJA'; createdAt: Date; fullName: string; documentType: string; documentNumber: string;
  address: string; phone: string; email: string; isMinor: boolean; guardianName: string | null; itemType: string;
  itemDescription: string; amountCents: number | null; detail: string; request: string; dueDate: string;
}, provider: { tradeName: string; businessName: string | null; ruc: string | null; address: string | null }): string {
  const when = c.createdAt.toLocaleString('es-PE', { timeZone: 'America/Lima', dateStyle: 'long', timeStyle: 'short' });
  const money = c.amountCents != null ? `S/ ${(c.amountCents / 100).toFixed(2)}` : 'No indicado';
  return [
    `Hoja de reclamación N.° ${c.code}`,
    `Fecha: ${when}`,
    '',
    `Proveedor: ${provider.businessName ?? provider.tradeName}${provider.ruc ? ` · RUC ${provider.ruc}` : ''}`,
    provider.address ? `Domicilio: ${provider.address}` : '',
    '',
    '1. Consumidor',
    `Nombre: ${c.fullName}`,
    `Documento: ${c.documentType} ${c.documentNumber}`,
    `Domicilio: ${c.address}`,
    `Teléfono: ${c.phone} · Correo: ${c.email}`,
    c.isMinor ? `Menor de edad. Padre, madre o apoderado: ${c.guardianName ?? '—'}` : '',
    '',
    '2. Bien contratado',
    `Tipo: ${c.itemType === 'PRODUCTO' ? 'Producto' : 'Servicio'}`,
    `Monto reclamado: ${money}`,
    `Descripción: ${c.itemDescription}`,
    '',
    `3. Detalle (${c.kind === 'RECLAMO' ? 'Reclamo: disconformidad con el servicio' : 'Queja: malestar con la atención'})`,
    c.detail,
    '',
    'Pedido del consumidor:',
    c.request,
    '',
    `Respuesta del proveedor: a más tardar el ${c.dueDate} (15 días hábiles).`,
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}
