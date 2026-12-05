// Tipos de las tablas y vistas de Supabase que usa la app (etapa 1).
import type { Currency } from '../lib/money'

export type UserRole = 'admin' | 'cliente' | 'mecanico' | 'socio'
export type PilotType = 'campeonato' | 'recreativo'
export type PilotCategory = 'VLR' | 'Shifter' | 'Mini' | 'Micro' | 'Tilly'
export type BillingMode = 'normal' | 'canje' | 'exento'
export type ChargeKind = 'mensualidad' | 'revision_motor' | 'mecanico_personalizado' | 'combustible' | 'repuesto' | 'kart' | 'otro'
export type ChargeStatus = 'por_revisar' | 'pendiente' | 'parcial' | 'pagado' | 'canje' | 'exento' | 'anulado'
export type DisplayStatus = ChargeStatus | 'atrasado'
export type PaymentMethod = 'sinpe' | 'transferencia' | 'efectivo' | 'canje'

export const CATEGORIES: PilotCategory[] = ['VLR', 'Shifter', 'Mini', 'Micro', 'Tilly']

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  sinpe: 'SINPE Móvil',
  transferencia: 'Transferencia',
  efectivo: 'Efectivo',
  canje: 'Canje',
}

export const BILLING_MODE_LABEL: Record<BillingMode, string> = {
  normal: 'Normal',
  canje: 'Canje',
  exento: 'Exento',
}

export interface Settings {
  id: 1
  exchange_rate: number
  default_billing_day: number
  team_name: string
  team_phone: string | null
  team_email: string | null
  sinpe_number: string | null
  sinpe_name: string | null
  bank_account: string | null
}

export interface Profile {
  id: string
  email: string
  full_name: string | null
  phone: string | null
  role: UserRole | null
  can_see_sales: boolean
  created_at: string
}

export interface Invitation {
  id: string
  email: string
  full_name: string | null
  role: UserRole
  can_see_sales: boolean
  accepted_at: string | null
  created_at: string
}

export interface CatalogItem {
  id: string
  kind: 'plan' | 'servicio' | 'repuesto' | 'kart' | 'combustible'
  code: string | null
  name: string
  description: string | null
  unit: string
  price_cents: number
  currency: Currency
  includes_telemetry: boolean
  active: boolean
  sort_order: number
}

export interface Account {
  id: string
  name: string
  phone: string | null
  email: string | null
  relationship: string | null
  billing_name: string | null
  billing_id_type: string | null
  billing_id: string | null
  billing_email: string | null
  notes: string | null
  active: boolean
}

export interface Pilot {
  id: string
  account_id: string
  first_name: string
  last_name: string
  kart_number: string | null
  birthdate: string | null
  phone: string | null
  email: string | null
  pilot_type: PilotType
  plan_item_id: string | null
  monthly_override_cents: number | null
  monthly_override_currency: Currency
  billing_mode: BillingMode
  start_date: string
  billing_day: number
  active: boolean
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
  notes: string | null
}

export interface PilotOverview extends Pilot {
  account_name: string | null
  account_phone: string | null
  account_email: string | null
  account_relationship: string | null
  plan_name: string | null
  plan_price_cents: number | null
  plan_currency: Currency | null
  categories: PilotCategory[]
  balance_usd_cents: number
  overdue_count: number
  next_due_date: string | null
}

export interface ChargeOverview {
  id: string
  account_id: string
  pilot_id: string | null
  kind: ChargeKind
  description: string
  period: string | null
  quantity: number
  amount_cents: number
  currency: Currency
  exchange_rate: number
  due_date: string
  status: ChargeStatus
  paid_cents: number
  notes: string | null
  created_at: string
  balance_cents: number
  is_overdue: boolean
  display_status: DisplayStatus
  days_overdue: number
  amount_usd_cents: number
  paid_usd_cents: number
  balance_usd_cents: number
  pilot_first_name: string | null
  pilot_last_name: string | null
  account_name: string | null
  account_phone: string | null
}

export interface Payment {
  id: string
  account_id: string
  pilot_id: string | null
  paid_on: string
  amount_cents: number
  currency: Currency
  exchange_rate: number
  method: PaymentMethod
  reference: string | null
  receipt_path: string | null
  status: 'por_verificar' | 'confirmado' | 'rechazado'
  notes: string | null
  created_at: string
}

export function pilotName(p: { first_name?: string | null; last_name?: string | null; pilot_first_name?: string | null; pilot_last_name?: string | null }): string {
  const first = p.first_name ?? p.pilot_first_name ?? ''
  const last = p.last_name ?? p.pilot_last_name ?? ''
  return `${first} ${last}`.trim()
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?'
}
