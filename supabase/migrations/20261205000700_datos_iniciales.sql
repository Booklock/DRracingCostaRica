-- =====================================================================
-- Datos iniciales: configuración y catálogo de planes y servicios.
-- SIN pilotos ni personas: la administración los agrega desde la app.
-- =====================================================================

insert into public.settings (id, exchange_rate, default_billing_day)
values (1, 450, 5)
on conflict (id) do nothing;

insert into public.catalog_items (kind, code, name, description, unit, price_cents, currency, includes_telemetry, sort_order)
values
  ('plan',     'plan_competicion', 'Plan Competición',
   'Mano de obra, bodegaje, kart listo, práctica ilimitada y telemetría', 'mes', 75000, 'USD', true, 1),
  ('plan',     'plan_recreativo',  'Plan Recreativo',
   'Mano de obra, bodegaje, kart listo y práctica ilimitada', 'mes', 65000, 'USD', false, 2),
  ('servicio', 'revision_motor',   'Revisión de motor', null, 'unidad', 15000, 'USD', false, 10),
  ('servicio', 'mecanico_personalizado', 'Mecánico personalizado', null, 'día', 3000000, 'CRC', false, 11)
on conflict (code) do nothing;
