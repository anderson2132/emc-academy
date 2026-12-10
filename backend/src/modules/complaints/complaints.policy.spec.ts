import { addBusinessDays, complaintCode, complaintSummary, limaDay } from './complaints.policy';

describe('Libro de Reclamaciones: reglas', () => {
  it('suma días hábiles saltando fines de semana', () => {
    expect(addBusinessDays('2026-12-09', 1)).toBe('2026-12-10'); // mié → jue
    expect(addBusinessDays('2026-12-11', 1)).toBe('2026-12-14'); // vie → lun
    expect(addBusinessDays('2026-12-12', 1)).toBe('2026-12-14'); // sáb → lun
    expect(addBusinessDays('2026-12-09', 15)).toBe('2026-12-30');
  });

  it('usa el día de Lima, no el de UTC', () => {
    expect(limaDay(new Date('2026-12-10T03:00:00Z'))).toBe('2026-12-09'); // 22:00 del 9 en Lima
  });

  it('numera con año y 6 dígitos', () => {
    expect(complaintCode(2026, 7)).toBe('2026-000007');
  });

  it('arma el resumen con los datos del menor y el plazo', () => {
    const t = complaintSummary({
      code: '2026-000001', kind: 'RECLAMO', createdAt: new Date('2026-12-09T15:00:00Z'), fullName: 'Ana Pérez', documentType: 'DNI',
      documentNumber: '12345678', address: 'Av. Lima 123', phone: '999999999', email: 'ana@example.com', isMinor: true,
      guardianName: 'Luis Pérez', itemType: 'SERVICIO', itemDescription: 'Curso Python', amountCents: 42000, detail: 'No hubo clase.',
      request: 'Reprogramar.', dueDate: '2026-12-30',
    }, { tradeName: 'EMC Academy', businessName: null, ruc: null, address: null });
    expect(t).toContain('N.° 2026-000001');
    expect(t).toContain('Padre, madre o apoderado: Luis Pérez');
    expect(t).toContain('S/ 420.00');
    expect(t).toContain('2026-12-30');
    expect(t).not.toMatch(/\n\n\n/);
  });
});
