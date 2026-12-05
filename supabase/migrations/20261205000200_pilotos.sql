-- =====================================================================
-- Etapa 1 · Catálogo, cuentas (responsables de pago) y pilotos
-- =====================================================================

-- ---------- Catálogo: planes, servicios, repuestos, karts ----------
create table public.catalog_items (
  id                  uuid primary key default gen_random_uuid(),
  kind                public.catalog_kind not null,
  code                text unique,                  -- ej. 'plan_competicion'
  name                text not null,
  description         text,
  unit                text not null default 'unidad', -- mes, día, unidad, litro
  price_cents         bigint not null check (price_cents >= 0),
  currency            public.currency_code not null default 'USD',
  includes_telemetry  boolean not null default false,
  active              boolean not null default true,
  sort_order          int not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create trigger catalog_items_updated_at before update on public.catalog_items
  for each row execute function public.set_updated_at();

-- ---------- Cuentas: quien paga (el piloto adulto o su encargado) ----------
-- Una cuenta puede tener varios pilotos (ej. un papá con dos hijos).
-- A la cuenta le llegan cobros, facturas y recordatorios.
create table public.accounts (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,                 -- nombre del responsable
  phone            text,                          -- WhatsApp
  email            text,
  relationship     text,                          -- 'el mismo piloto', 'madre', 'padre', ...
  billing_name     text,                          -- nombre para la factura (si es distinto)
  billing_id_type  text check (billing_id_type in ('fisica', 'juridica', 'dimex', 'nite', 'extranjero')),
  billing_id       text,                          -- cédula
  billing_email    text,
  notes            text,
  active           boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger accounts_updated_at before update on public.accounts
  for each row execute function public.set_updated_at();

-- ---------- Pilotos ----------
create table public.pilots (
  id                         uuid primary key default gen_random_uuid(),
  account_id                 uuid not null references public.accounts(id) on delete restrict,
  first_name                 text not null,
  last_name                  text not null default '',
  kart_number                text,
  birthdate                  date,
  phone                      text,
  email                      text,
  pilot_type                 public.pilot_type not null default 'recreativo',
  plan_item_id               uuid references public.catalog_items(id) on delete restrict,
  -- Tarifa especial (ej. 2 categorías). Si es null se usa el precio del plan.
  monthly_override_cents     bigint check (monthly_override_cents >= 0),
  monthly_override_currency  public.currency_code not null default 'USD',
  billing_mode               public.billing_mode not null default 'normal',
  start_date                 date not null default public.cr_today(),
  -- Día del mes en que vence su mensualidad (según cuándo entró al programa).
  billing_day                int not null check (billing_day between 1 and 28),
  active                     boolean not null default true,
  emergency_contact_name     text,
  emergency_contact_phone    text,
  notes                      text,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create index pilots_account_idx on public.pilots (account_id);
create trigger pilots_updated_at before update on public.pilots
  for each row execute function public.set_updated_at();

-- Si no se indica el día de cobro, se toma el día de la fecha de ingreso (máx. 28).
create or replace function public.pilots_default_billing_day()
returns trigger language plpgsql as $$
begin
  if new.billing_day is null then
    new.billing_day := least(extract(day from new.start_date)::int, 28);
  end if;
  return new;
end $$;
create trigger pilots_billing_day before insert on public.pilots
  for each row execute function public.pilots_default_billing_day();

-- Un piloto puede correr varias categorías.
create table public.pilot_categories (
  pilot_id  uuid not null references public.pilots(id) on delete cascade,
  category  public.pilot_category not null,
  primary key (pilot_id, category)
);
