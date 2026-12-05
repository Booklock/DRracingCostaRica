// Montos SIEMPRE como enteros en la unidad mínima (centavos / céntimos).
export type Currency = 'USD' | 'CRC'

export const CURRENCY_SYMBOL: Record<Currency, string> = { USD: '$', CRC: '₡' }

function groupThousands(n: string): string {
  return n.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** 75000 USD → "$750" · 3000050 CRC → "₡30.000,50". Formato de Costa Rica. */
export function formatMoney(cents: number, currency: Currency = 'USD', opts: { decimals?: 'auto' | 'always' } = {}): string {
  const negative = cents < 0
  const abs = Math.abs(Math.round(cents))
  const whole = Math.floor(abs / 100)
  const frac = abs % 100
  const showDecimals = opts.decimals === 'always' || frac !== 0
  const text = groupThousands(String(whole)) + (showDecimals ? ',' + String(frac).padStart(2, '0') : '')
  return (negative ? '-' : '') + CURRENCY_SYMBOL[currency] + text
}

/**
 * Lee lo que escribe la usuaria y lo pasa a centavos.
 * Acepta "750", "750,50", "30.000", "30 000", "₡30.000", "$1.033,25", "7.5".
 * Devuelve null si no es un número válido.
 */
export function parseMoney(input: string): number | null {
  let s = input.replace(/[\s$₡]/g, '').trim()
  if (!s) return null
  if (s.includes(',')) {
    // La coma es el decimal; los puntos son miles.
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (s.includes('.')) {
    const parts = s.split('.')
    const last = parts[parts.length - 1]
    // "30.000" o "1.250.000" → miles. "7.5" o "750.25" → decimal.
    if (parts.length > 2 || last.length === 3) s = parts.join('')
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const [w, f = ''] = s.split('.')
  return Number(w) * 100 + Number(f.padEnd(2, '0'))
}

/** Convierte centavos entre monedas. rate = colones por US$1 (ej. 450). */
export function convertCents(cents: number, from: Currency, to: Currency, rate: number): number {
  if (from === to) return cents
  return from === 'USD' ? Math.round(cents * rate) : Math.round(cents / rate)
}

/** Para mostrar un monto en el input sin símbolo: 75000 → "750", 3000050 → "30.000,50". */
export function centsToInput(cents: number): string {
  return formatMoney(cents, 'USD').replace('$', '')
}
