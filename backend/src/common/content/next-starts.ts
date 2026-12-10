/** Fecha de hoy en Lima (YYYY-MM-DD): un grupo que inicia hoy todavía se anuncia. */
const todayLima = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());

/** Próximos inicios públicos: solo fecha y horario (nunca Zoom, cupos ni alumnos). */
export function nextStarts(groups: { startDate: Date; schedule: unknown }[], today = todayLima()) {
  return groups
    .map((g) => ({ date: g.startDate.toISOString().slice(0, 10), schedule: scheduleText(g.schedule) }))
    .filter((g) => g.date >= today)
    .slice(0, 3);
}

function scheduleText(schedule: unknown): string | null {
  if (schedule && typeof schedule === 'object' && 'text' in schedule && typeof (schedule as { text: unknown }).text === 'string') {
    return (schedule as { text: string }).text.trim() || null;
  }
  return null;
}
