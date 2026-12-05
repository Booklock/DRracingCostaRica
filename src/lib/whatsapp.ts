/** Normaliza un teléfono para wa.me. Números de 8 dígitos se asumen de Costa Rica (+506). */
export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 8) return '506' + digits
  if (digits.length >= 10) return digits
  return null
}

export function whatsappLink(phone: string | null | undefined, message: string): string | null {
  const p = normalizePhone(phone)
  if (!p) return null
  return `https://wa.me/${p}?text=${encodeURIComponent(message)}`
}
