# DR Racing Costa Rica — App web del equipo

App interna de un equipo de go-karts. **Función principal: que la administradora dé seguimiento a cada piloto según su plan (mensualidades y pagos).** Todo lo demás es valor agregado para otros usuarios. La usuaria principal no es técnica: **cada tarea frecuente debe hacerse en 2–3 toques desde el celular.**

## Stack
React 19 + Vite + TypeScript · Tailwind CSS v4 · TanStack Query · Supabase (Postgres, Auth, Storage, RLS, pg_cron) · Netlify · PWA (`vite-plugin-pwa`).

## Comandos
- `npm run dev` — desarrollo (requiere `.env`, ver `.env.example`)
- `npm run build` — typecheck + build
- `npm test` — pruebas unitarias (Vitest)
- `npm run test:db` — aplica las migraciones en un Postgres local temporal y corre `supabase/tests/*.sql` (permisos, mensualidades, pagos)
- `npm run sql:bundle` — regenera `supabase/instalar.sql` (todas las migraciones en un archivo). **Correrlo siempre que se agregue o cambie una migración.**

## Etapas
1. ✅ **Seguimiento por plan:** admins, cuentas/responsables, pilotos, mensualidades automáticas, pagos (parciales, comprobante), recordatorios WhatsApp, inicio, configuración.
2. Cargos extra (revisión de motor, mecánico personalizado, combustible, repuestos), cotizaciones y facturas (PDF manual con `InvoiceProvider`).
3. Calendario de eventos y asistencia.
4. Portal de responsables/pilotos (invitación por correo ligada a una cuenta).
5. Mecánicos (karts asignados, servicios → cargos `por_revisar`).
6. Socios: gastos, reportes y reparto de utilidad.
7. Integraciones: factura electrónica de Hacienda, telemetría.

Cada etapa agrega migraciones nuevas; **nunca editar una migración ya aplicada en producción**: crear una nueva.

## Reglas de negocio
- **Planes:** Competición $750/mes (incluye telemetría) y Recreativo $650/mes. Incluyen mano de obra, bodegaje, kart listo y práctica ilimitada. Precios editables en el catálogo (`catalog_items`, `kind='plan'`).
- **Servicios extra:** revisión de motor $150; mecánico personalizado ₡30.000/día; combustible al costo + margen (`settings.fuel_margin_pct`); karts y repuestos DR Racing según lista.
- **Monedas:** USD y CRC. Tipo de cambio configurable (`settings.exchange_rate`, por defecto ₡450). **Cada cargo y cada pago guardan su moneda y el tipo de cambio usado.** Los totales del inicio se muestran en USD.
- **Cuentas (responsables de pago):** `accounts` es quien paga (el piloto adulto o su encargado). Una cuenta puede tener varios pilotos (hermanos). A la cuenta le llegan cobros, recordatorios y facturas. Cargos y pagos llevan `account_id` (+ `pilot_id`).
- **Tarifas especiales por piloto:** `monthly_override_cents` (+ moneda), o `billing_mode`: `normal`, `canje` (paga con un bien; el cargo nace en estado `canje` y no es ingreso en efectivo), `exento` (sin mensualidad; se genera un registro en $0 con estado `exento` que sirve de boleta/recordatorio).
- **Mensualidades:** cada piloto tiene su **día de cobro** (`billing_day`, 1–28), por defecto el día de su fecha de ingreso. `generate_monthly_charges()` crea la mensualidad del mes de cada piloto activo cuyo vencimiento es ≥ su fecha de ingreso. Es idempotente (índice único piloto+mes). pg_cron la corre **todos los días** a las 6:05 a.m. CR; también hay botón en *Más*.
- **Estados de cargo:** `pendiente`, `parcial`, `pagado` (derivados de lo pagado por trigger), y manuales `canje`, `exento`, `anulado`, `por_revisar` (cargos de mecánicos, etapa 5). **"Atrasado" no se guarda:** se calcula en `charges_overview` (pendiente/parcial con vencimiento pasado).
- **Pagos:** pueden ser parciales y en otra moneda que el cargo. Métodos: SINPE Móvil, transferencia, efectivo, canje. Comprobante opcional en Storage (`receipts/{account_id}/…`). Se registran con la RPC `register_payment` (convierte moneda, tolerancia 1 % por redondeo, nunca sobrepasa el saldo). `payment_allocations` vincula pago↔cargo; `charges.paid_cents` lo mantiene un trigger. Borrar un pago revierte el estado del cargo.
- **Recordatorios:** links `wa.me` con el mensaje ya escrito (teléfonos de 8 dígitos → +506). WhatsApp no permite envío masivo: se muestra una lista con un botón por persona.
- **Cotizaciones (etapa 2):** ítems del catálogo; estados borrador, enviada, aceptada, rechazada; aceptada → factura con un toque.
- **Facturación (etapa 2):** interfaz `InvoiceProvider` con implementación `manual` (PDF propio, consecutivo sin huecos vía tabla de contadores). Hacienda se conecta después como otro proveedor sin reescribir.
- **Reparto de utilidad (etapa 6):** 12,5 % administradora, 50 % Arturo, 37,5 % José. Gastos fijos: salarios, aguinaldo (1/12 del salario), alquiler, servicios, otros.
- **Categorías:** VLR, Shifter, Mini, Micro, Tilly (un piloto puede tener varias, `pilot_categories`). Tipo: campeonato o recreativo.

## Roles y permisos (siempre con RLS, nunca solo en el frontend)
- Roles en `profiles.role`: `admin`, `cliente` (responsable/piloto), `mecanico`, `socio`. `null` = sin acceso.
- **Nadie entra sin invitación:** `invitations` (correo + rol). Al primer login (magic link / código) el trigger `handle_new_user` crea el perfil y aplica la invitación. El rol solo sube por invitación. Un usuario no puede cambiarse su propio rol (trigger `profiles_guard`).
- **admin** (puede haber varios): todo. **socio:** lectura de pilotos (y reportes en etapa 6); `can_see_sales` = ve oportunidades de venta (José). **cliente** (etapa 4): solo los pilotos/cobros de sus cuentas. **mecánico** (etapa 5): karts asignados y calendario, nada financiero.
- Helpers: `app_role()`, `is_admin()` (security definer). Las vistas usan `security_invoker = true` para respetar RLS.
- Primer admin: insertar una invitación desde el SQL Editor (ver `docs/GUIA_SUPABASE_NETLIFY.md`).

## Convenciones
- **Dinero:** enteros en la unidad mínima (`*_cents`: centavos USD / céntimos CRC), `bigint` en Postgres, `number` entero en TS. Nunca float. Tipo de cambio = `numeric(10,2)`. Formato CR: `$6.100`, `₡30.000,50` (`src/lib/money.ts`). `parseMoney` acepta lo que escribe la usuaria ("30.000", "750,50").
- **Fechas:** zona `America/Costa_Rica` (`cr_today()` en SQL, `todayCR()` en TS). Fechas sin hora como `YYYY-MM-DD`.
- **Idioma:** toda la interfaz en español de Costa Rica, tratando de **usted** ("Escriba su correo"). Mensajes de error entendibles (`errorMessage()`).
- **UI:** mobile-first; botones y toques ≥ 44 px (`min-h-11`); fondo `#F4F4F2` (`bg-bg`), encabezados `#141414` (`bg-ink`), acento `#C1121F` (`accent`); títulos Barlow Condensed (`font-display`), texto Inter. Navegación inferior. Acciones secundarias en `Sheet` (panel inferior). Etiquetas en todos los campos; `aria-label` en botones de ícono.
- **Estructura:** `src/features/<módulo>/` (páginas, componentes y `api.ts` con hooks de TanStack Query), `src/components/ui` (primitivas), `src/lib` (utilidades), `src/types/db.ts` (tipos de tablas/vistas — actualizarlos al cambiar el esquema).
- **Migraciones:** `supabase/migrations/AAAAMMDDHHMMSS_nombre.sql`. Agregar pruebas en `supabase/tests/` para reglas de negocio y RLS. El stub `00_supabase_stub.sql` imita `auth`/`storage` solo para pruebas locales.
- Sin datos de personas en el repo (el seed no trae pilotos): la administración los agrega desde la app.
