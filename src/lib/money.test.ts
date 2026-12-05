import { describe, expect, it } from 'vitest'
import { convertCents, formatMoney, parseMoney } from './money'
import { normalizePhone, whatsappLink } from './whatsapp'

describe('formatMoney', () => {
  it('formatea como en Costa Rica', () => {
    expect(formatMoney(75000, 'USD')).toBe('$750')
    expect(formatMoney(610000, 'USD')).toBe('$6.100')
    expect(formatMoney(3000000, 'CRC')).toBe('₡30.000')
    expect(formatMoney(103325, 'USD')).toBe('$1.033,25')
    expect(formatMoney(0, 'USD')).toBe('$0')
  })
})

describe('parseMoney', () => {
  it('entiende lo que escribe la usuaria', () => {
    expect(parseMoney('750')).toBe(75000)
    expect(parseMoney('750,50')).toBe(75050)
    expect(parseMoney('30.000')).toBe(3000000)
    expect(parseMoney('₡30.000')).toBe(3000000)
    expect(parseMoney('1.250.000')).toBe(125000000)
    expect(parseMoney('$1.033,25')).toBe(103325)
    expect(parseMoney('7.5')).toBe(750)
    expect(parseMoney('30 000')).toBe(3000000)
    expect(parseMoney('abc')).toBeNull()
    expect(parseMoney('')).toBeNull()
    expect(parseMoney('1,234')).toBeNull()
  })
})

describe('convertCents', () => {
  it('convierte con el tipo de cambio', () => {
    expect(convertCents(75000, 'USD', 'CRC', 450)).toBe(33750000)
    expect(convertCents(13500000, 'CRC', 'USD', 450)).toBe(30000)
    expect(convertCents(500, 'USD', 'USD', 450)).toBe(500)
  })
})

describe('whatsapp', () => {
  it('agrega 506 a números de 8 dígitos', () => {
    expect(normalizePhone('8888-7777')).toBe('50688887777')
    expect(normalizePhone('+506 8888 7777')).toBe('50688887777')
    expect(normalizePhone('123')).toBeNull()
    expect(whatsappLink('88887777', 'Hola ¿qué tal?')).toBe('https://wa.me/50688887777?text=Hola%20%C2%BFqu%C3%A9%20tal%3F')
  })
})
