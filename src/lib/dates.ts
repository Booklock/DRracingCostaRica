const TZ = 'America/Costa_Rica'

/** Fecha de hoy en Costa Rica como 'YYYY-MM-DD'. */
export function todayCR(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
}

/** 'YYYY-MM-DD' → Date a mediodía local (evita saltos de día por zona horaria). */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export function toISODate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/** "5 dic" */
export function shortDate(iso: string): string {
  const d = parseISODate(iso)
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`
}

/** "5 de diciembre de 2026" */
export function longDate(iso: string): string {
  const d = parseISODate(iso)
  return `${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}`
}

/** "Miércoles 3 de diciembre" */
export function weekdayDate(iso: string): string {
  const d = parseISODate(iso)
  const w = WEEKDAYS[d.getDay()]
  return `${w[0].toUpperCase()}${w.slice(1)} ${d.getDate()} de ${MONTHS[d.getMonth()]}`
}

/** Primer día del mes: '2026-12-05' → '2026-12-01' */
export function monthStart(iso: string): string {
  return iso.slice(0, 8) + '01'
}

export function addMonths(isoMonth: string, n: number): string {
  const d = parseISODate(isoMonth)
  return toISODate(new Date(d.getFullYear(), d.getMonth() + n, 1, 12))
}

/** "diciembre 2026" */
export function monthLabel(isoMonth: string): string {
  const d = parseISODate(isoMonth)
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((parseISODate(toISO).getTime() - parseISODate(fromISO).getTime()) / 86_400_000)
}
