import { nextStarts } from './next-starts';

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe('nextStarts', () => {
  it('devuelve fecha y horario de los grupos desde hoy, máximo 3', () => {
    const groups = [
      { startDate: d('2026-12-01'), schedule: { text: 'Lun y mié 7 p. m.' } },
      { startDate: d('2026-12-10'), schedule: { text: '  Mar y jue 7 p. m. ' } },
      { startDate: d('2027-01-05'), schedule: null },
      { startDate: d('2027-01-12'), schedule: { text: '' } },
      { startDate: d('2027-02-01'), schedule: { other: 1 } },
    ];
    expect(nextStarts(groups, '2026-12-10')).toEqual([
      { date: '2026-12-10', schedule: 'Mar y jue 7 p. m.' },
      { date: '2027-01-05', schedule: null },
      { date: '2027-01-12', schedule: null },
    ]);
  });

  it('sin grupos futuros devuelve lista vacía', () => {
    expect(nextStarts([{ startDate: d('2026-01-01'), schedule: null }], '2026-12-10')).toEqual([]);
  });
});
