-- ARCHIVO GENERADO por scripts/bundle-sql.sh — no editar a mano.
-- Pegar completo en Supabase → SQL Editor → Run (solo la primera vez, en un proyecto vacío).

-- >>> 20261205000100_base.sql
-- =====================================================================
-- Etapa 1 · Base: tipos, configuración, perfiles, invitaciones y roles
-- =====================================================================

-- ---------- Tipos (enums) ----------
create type public.user_role         as enum ('admin', 'cliente', 'mecanico', 'socio');
create type public.currency_code     as enum ('USD', 'CRC');
create type public.pilot_type        as enum ('campeonato', 'recreativo');
create type public.pilot_category    as enum ('VLR', 'Shifter', 'Mini', 'Micro', 'Tilly');
create type public.billing_mode      as enum ('normal', 'canje', 'exento');
create type public.catalog_kind      as enum ('plan', 'servicio', 'repuesto', 'kart', 'combustible');
create type public.charge_kind       as enum ('mensualidad', 'revision_motor', 'mecanico_personalizado',
                                              'combustible', 'repuesto', 'kart', 'otro');
create type public.charge_status     as enum ('por_revisar', 'pendiente', 'parcial', 'pagado',
                                              'canje', 'exento', 'anulado');
create type public.charge_source     as enum ('auto', 'admin', 'mecanico', 'cliente');
create type public.payment_method    as enum ('sinpe', 'transferencia', 'efectivo', 'canje');
create type public.payment_status    as enum ('por_verificar', 'confirmado', 'rechazado');

-- ---------- Utilidades ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Fecha de hoy en Costa Rica (el servidor corre en UTC).
create or replace function public.cr_today()
returns date language sql stable as $$
  select (now() at time zone 'America/Costa_Rica')::date
$$;

-- ---------- Configuración (una sola fila) ----------
create table public.settings (
  id                    int primary key default 1 check (id = 1),
  exchange_rate         numeric(10,2) not null default 450 check (exchange_rate > 0), -- ₡ por US$1
  default_billing_day   int not null default 5 check (default_billing_day between 1 and 28),
  fuel_margin_pct       numeric(5,2) not null default 0,
  team_name             text not null default 'DR Racing Costa Rica',
  team_legal_id         text,
  team_phone            text,
  team_email            text,
  sinpe_number          text,
  sinpe_name            text,
  bank_account          text,
  invoice_provider      text not null default 'manual',
  updated_at            timestamptz not null default now()
);
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------- Perfiles (1:1 con auth.users) ----------
create table public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  email          text not null,
  full_name      text,
  phone          text,
  role           public.user_role,           -- null = sin acceso
  can_see_sales  boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------- Helpers de rol (security definer para usarlos dentro de RLS) ----------
create or replace function public.app_role()
returns public.user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.role_rank(r public.user_role)
returns int language sql immutable as $$
  select case r when 'admin' then 4 when 'socio' then 3 when 'mecanico' then 2 when 'cliente' then 1 else 0 end
$$;

-- Un usuario que no es admin no puede cambiarse el rol ni los permisos.
create or replace function public.profiles_guard()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role          := old.role;
    new.can_see_sales := old.can_see_sales;
    new.email         := old.email;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- ---------- Invitaciones ----------
-- Nadie tiene acceso sin invitación. La administradora invita un correo con un rol;
-- cuando esa persona entra por primera vez (magic link), recibe el rol.
create table public.invitations (
  id            uuid primary key default gen_random_uuid(),
  email         text not null,
  full_name     text,
  role          public.user_role not null,
  can_see_sales boolean not null default false,
  invited_by    uuid references public.profiles(id) on delete set null,
  accepted_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index invitations_email_idx on public.invitations (lower(email));

-- Aplica todas las invitaciones pendientes de un perfil.
create or replace function public.apply_invitations(p_profile_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_profile public.profiles;
  inv       public.invitations;
begin
  select * into v_profile from public.profiles where id = p_profile_id;
  if not found then return; end if;

  for inv in
    select * from public.invitations
    where lower(email) = lower(v_profile.email) and accepted_at is null
    order by created_at
  loop
    -- El rol solo sube (admin > socio > mecánico > cliente), nunca baja por invitación.
    if v_profile.role is null or public.role_rank(inv.role) > public.role_rank(v_profile.role) then
      v_profile.role := inv.role;
    end if;
    v_profile.can_see_sales := v_profile.can_see_sales or inv.can_see_sales;
    v_profile.full_name     := coalesce(v_profile.full_name, inv.full_name);

    update public.invitations set accepted_at = now() where id = inv.id;
  end loop;

  update public.profiles
     set role = v_profile.role,
         can_see_sales = v_profile.can_see_sales,
         full_name = v_profile.full_name
   where id = p_profile_id;
end $$;

-- Al crearse un usuario en Auth → crear su perfil y aplicar invitaciones.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  perform public.apply_invitations(new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Si se invita a alguien que ya tiene usuario → aplicar de inmediato.
create or replace function public.handle_new_invitation()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from public.profiles where lower(email) = lower(new.email);
  if v_id is not null then
    perform public.apply_invitations(v_id);
  end if;
  return new;
end $$;
create trigger on_invitation_created after insert on public.invitations
  for each row execute function public.handle_new_invitation();

-- >>> 20261205000200_pilotos.sql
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

-- >>> 20261205000300_cobros.sql
-- =====================================================================
-- Etapa 1 · Cobros: cargos (mensualidades y extras), pagos y asignaciones
-- Todos los montos son ENTEROS en la unidad mínima (centavos / céntimos).
-- =====================================================================

-- ---------- Conversión de moneda ----------
-- rate = colones por US$1.  1 USD-centavo = rate CRC-céntimos.
create or replace function public.convert_cents(
  p_amount bigint, p_from public.currency_code, p_to public.currency_code, p_rate numeric)
returns bigint language sql immutable as $$
  select case
    when p_from = p_to then p_amount
    when p_from = 'USD' and p_to = 'CRC' then round(p_amount * p_rate)::bigint
    else round(p_amount / p_rate)::bigint                       -- CRC → USD
  end
$$;

create or replace function public.to_usd_cents(
  p_amount bigint, p_currency public.currency_code, p_rate numeric)
returns bigint language sql immutable as $$
  select public.convert_cents(p_amount, p_currency, 'USD', p_rate)
$$;

create or replace function public.month_name_es(d date)
returns text language sql immutable as $$
  select (array['enero','febrero','marzo','abril','mayo','junio','julio',
                'agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from d)::int]
$$;

-- ---------- Cargos ----------
create table public.charges (
  id               uuid primary key default gen_random_uuid(),
  account_id       uuid not null references public.accounts(id) on delete restrict,
  pilot_id         uuid references public.pilots(id) on delete set null,
  kind             public.charge_kind not null,
  description      text not null,
  period           date check (period = date_trunc('month', period)::date), -- mes (solo mensualidades)
  quantity         numeric(10,2) not null default 1 check (quantity > 0),
  amount_cents     bigint not null check (amount_cents >= 0),   -- total del cargo
  currency         public.currency_code not null,
  exchange_rate    numeric(10,2) not null check (exchange_rate > 0),
  due_date         date not null,
  status           public.charge_status not null default 'pendiente',
  paid_cents       bigint not null default 0,                  -- mantenido por triggers, en la moneda del cargo
  source           public.charge_source not null default 'admin',
  catalog_item_id  uuid references public.catalog_items(id) on delete set null,
  notes            text,
  created_by       uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (kind <> 'mensualidad' or period is not null)
);
create index charges_account_idx on public.charges (account_id);
create index charges_pilot_idx   on public.charges (pilot_id);
create index charges_due_idx     on public.charges (due_date);
-- Nunca dos mensualidades del mismo mes para un piloto.
create unique index charges_monthly_unique on public.charges (pilot_id, period) where kind = 'mensualidad';

create trigger charges_updated_at before update on public.charges
  for each row execute function public.set_updated_at();

-- El estado pendiente / parcial / pagado se deriva de lo pagado.
-- Los estados "manuales" (anulado, canje, exento, por_revisar) se respetan.
create or replace function public.charges_derive_status()
returns trigger language plpgsql as $$
begin
  if new.status in ('anulado', 'canje', 'exento', 'por_revisar') then
    return new;
  end if;
  new.status := case
    when new.paid_cents >= new.amount_cents then 'pagado'
    when new.paid_cents > 0 then 'parcial'
    else 'pendiente'
  end::public.charge_status;
  return new;
end $$;
create trigger charges_status before insert or update on public.charges
  for each row execute function public.charges_derive_status();

-- ---------- Pagos ----------
create table public.payments (
  id             uuid primary key default gen_random_uuid(),
  account_id     uuid not null references public.accounts(id) on delete restrict,
  pilot_id       uuid references public.pilots(id) on delete set null,
  paid_on        date not null default public.cr_today(),
  amount_cents   bigint not null check (amount_cents > 0),
  currency       public.currency_code not null,
  exchange_rate  numeric(10,2) not null check (exchange_rate > 0),
  method         public.payment_method not null,
  reference      text,                      -- nº de comprobante SINPE / transferencia
  receipt_path   text,                      -- archivo en Storage (bucket receipts)
  status         public.payment_status not null default 'confirmado',
  notes          text,
  created_by     uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now()
);
create index payments_account_idx on public.payments (account_id);

-- Qué parte de cada pago se aplicó a cada cargo (permite pagos parciales
-- y que un pago cubra varios cargos). amount_cents está en la moneda del CARGO.
create table public.payment_allocations (
  id            uuid primary key default gen_random_uuid(),
  payment_id    uuid not null references public.payments(id) on delete cascade,
  charge_id     uuid not null references public.charges(id) on delete cascade,
  amount_cents  bigint not null check (amount_cents > 0),
  unique (payment_id, charge_id)
);
create index payment_allocations_charge_idx on public.payment_allocations (charge_id);

-- Recalcula lo pagado de un cargo (solo cuentan pagos confirmados).
create or replace function public.refresh_charge_paid(p_charge_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.charges c
     set paid_cents = coalesce((
           select sum(a.amount_cents)
             from public.payment_allocations a
             join public.payments p on p.id = a.payment_id
            where a.charge_id = c.id and p.status = 'confirmado'), 0)
   where c.id = p_charge_id;
$$;

create or replace function public.payment_allocations_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform public.refresh_charge_paid(old.charge_id); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform public.refresh_charge_paid(new.charge_id); end if;
  return null;
end $$;
create trigger payment_allocations_refresh
  after insert or update or delete on public.payment_allocations
  for each row execute function public.payment_allocations_changed();

create or replace function public.payments_status_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select charge_id from public.payment_allocations where payment_id = new.id loop
    perform public.refresh_charge_paid(r.charge_id);
  end loop;
  return null;
end $$;
create trigger payments_status_refresh
  after update of status on public.payments
  for each row execute function public.payments_status_changed();

-- ---------- Registrar un pago a un cargo (una sola transacción) ----------
create or replace function public.register_payment(
  p_charge_id      uuid,
  p_amount_cents   bigint,
  p_currency       public.currency_code,
  p_method         public.payment_method,
  p_exchange_rate  numeric default null,
  p_paid_on        date default null,
  p_reference      text default null,
  p_receipt_path   text default null,
  p_notes          text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  c          public.charges;
  v_rate     numeric;
  v_alloc    bigint;
  v_balance  bigint;
  v_payment  uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo la administración puede registrar pagos' using errcode = '42501';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'El monto debe ser mayor a cero';
  end if;

  select * into c from public.charges where id = p_charge_id for update;
  if not found then raise exception 'Cargo no encontrado'; end if;
  if c.status in ('anulado', 'exento') then
    raise exception 'Este cargo no se puede cobrar (estado: %)', c.status;
  end if;

  v_balance := c.amount_cents - c.paid_cents;
  if v_balance <= 0 then raise exception 'Este cargo ya está pagado'; end if;

  v_rate  := coalesce(p_exchange_rate, (select exchange_rate from public.settings where id = 1), 450);
  v_alloc := public.convert_cents(p_amount_cents, p_currency, c.currency, v_rate);

  -- Tolerancia de 1 % por redondeo del tipo de cambio.
  if v_alloc > v_balance + greatest(v_balance / 100, 1) then
    raise exception 'El monto supera el saldo pendiente del cargo';
  end if;
  v_alloc := least(v_alloc, v_balance);

  insert into public.payments (account_id, pilot_id, paid_on, amount_cents, currency, exchange_rate,
                               method, reference, receipt_path, notes)
  values (c.account_id, c.pilot_id, coalesce(p_paid_on, public.cr_today()), p_amount_cents, p_currency,
          v_rate, p_method, p_reference, p_receipt_path, p_notes)
  returning id into v_payment;

  if v_alloc > 0 then
    insert into public.payment_allocations (payment_id, charge_id, amount_cents)
    values (v_payment, c.id, v_alloc);
  end if;

  return v_payment;
end $$;

-- ---------- Mensualidades automáticas ----------
-- Crea la mensualidad del mes para cada piloto activo. Es idempotente:
-- se puede correr muchas veces sin duplicar (índice único por piloto+mes).
--   · Vence el día de cobro del piloto (billing_day).
--   · Solo si el piloto ya había ingresado para esa fecha.
--   · Tarifa especial si existe; si no, el precio del plan.
--   · Canje → estado 'canje' (no es ingreso en efectivo).
--   · Exento → registro en $0 con estado 'exento' (sirve de boleta / recordatorio).
create or replace function public.generate_monthly_charges(p_period date default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_period date := date_trunc('month', coalesce(p_period, public.cr_today()))::date;
  v_count  int;
begin
  -- El cron corre sin usuario (auth.uid() null). Desde la app, solo admins.
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Solo la administración puede generar mensualidades' using errcode = '42501';
  end if;

  insert into public.charges (account_id, pilot_id, kind, description, period, quantity,
                              amount_cents, currency, exchange_rate, due_date, status,
                              source, catalog_item_id, created_by)
  select p.account_id,
         p.id,
         'mensualidad',
         'Mensualidad ' || public.month_name_es(v_period)
           || coalesce(' · ' || ci.name, '')
           || case p.billing_mode when 'exento' then ' (exento)' when 'canje' then ' (canje)' else '' end,
         v_period,
         1,
         case when p.billing_mode = 'exento' then 0
              else coalesce(p.monthly_override_cents, ci.price_cents) end,
         case when p.monthly_override_cents is not null then p.monthly_override_currency
              else coalesce(ci.currency, 'USD') end,
         s.exchange_rate,
         make_date(extract(year from v_period)::int, extract(month from v_period)::int, p.billing_day),
         case p.billing_mode when 'canje' then 'canje' when 'exento' then 'exento' else 'pendiente' end::public.charge_status,
         'auto',
         ci.id,
         null
    from public.pilots p
    left join public.catalog_items ci on ci.id = p.plan_item_id
   cross join public.settings s
   where s.id = 1
     and p.active
     and p.start_date <= make_date(extract(year from v_period)::int, extract(month from v_period)::int, p.billing_day)
     and (p.billing_mode = 'exento' or coalesce(p.monthly_override_cents, ci.price_cents) is not null)
  on conflict (pilot_id, period) where kind = 'mensualidad' do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------- Vistas para la app ----------
-- "Atrasado" no se guarda: se calcula (pendiente/parcial con vencimiento pasado).
create view public.charges_overview with (security_invoker = true) as
select c.*,
       greatest(c.amount_cents - c.paid_cents, 0)                                        as balance_cents,
       (c.status in ('pendiente', 'parcial') and c.due_date < public.cr_today())        as is_overdue,
       case when c.status in ('pendiente', 'parcial') and c.due_date < public.cr_today()
            then 'atrasado' else c.status::text end                                      as display_status,
       greatest(public.cr_today() - c.due_date, 0)                                       as days_overdue,
       public.to_usd_cents(c.amount_cents, c.currency, c.exchange_rate)                  as amount_usd_cents,
       public.to_usd_cents(c.paid_cents, c.currency, c.exchange_rate)                    as paid_usd_cents,
       public.to_usd_cents(greatest(c.amount_cents - c.paid_cents, 0), c.currency, c.exchange_rate) as balance_usd_cents,
       p.first_name   as pilot_first_name,
       p.last_name    as pilot_last_name,
       a.name         as account_name,
       a.phone        as account_phone
  from public.charges c
  left join public.pilots p   on p.id = c.pilot_id
  left join public.accounts a on a.id = c.account_id;

create view public.pilots_overview with (security_invoker = true) as
select p.*,
       a.name         as account_name,
       a.phone        as account_phone,
       a.email        as account_email,
       a.relationship as account_relationship,
       ci.name        as plan_name,
       ci.price_cents as plan_price_cents,
       ci.currency    as plan_currency,
       coalesce((select array_agg(pc.category order by pc.category)
                   from public.pilot_categories pc where pc.pilot_id = p.id),
                '{}'::public.pilot_category[])                         as categories,
       coalesce(b.balance_usd_cents, 0)                                as balance_usd_cents,
       coalesce(b.overdue_count, 0)                                    as overdue_count,
       b.next_due_date
  from public.pilots p
  left join public.accounts a       on a.id = p.account_id
  left join public.catalog_items ci on ci.id = p.plan_item_id
  left join lateral (
        select sum(public.to_usd_cents(c.amount_cents - c.paid_cents, c.currency, c.exchange_rate)) as balance_usd_cents,
               count(*) filter (where c.due_date < public.cr_today())                                 as overdue_count,
               min(c.due_date)                                                                         as next_due_date
          from public.charges c
         where c.pilot_id = p.id and c.status in ('pendiente', 'parcial')
       ) b on true;

-- >>> 20261205000400_rls.sql
-- =====================================================================
-- Etapa 1 · Seguridad a nivel de fila (RLS)
-- Regla general: sin rol (profiles.role null) no se ve nada.
-- Etapa 1 = admin. Socio: solo lectura de pilotos. Cliente y mecánico
-- reciben sus políticas en las etapas 4 y 5.
-- =====================================================================

alter table public.settings            enable row level security;
alter table public.profiles            enable row level security;
alter table public.invitations         enable row level security;
alter table public.catalog_items       enable row level security;
alter table public.accounts            enable row level security;
alter table public.pilots              enable row level security;
alter table public.pilot_categories    enable row level security;
alter table public.charges             enable row level security;
alter table public.payments            enable row level security;
alter table public.payment_allocations enable row level security;

-- ---------- settings ----------
create policy settings_read  on public.settings for select to authenticated
  using (public.app_role() is not null);
create policy settings_admin on public.settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- profiles ----------
create policy profiles_read_self  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());   -- el trigger profiles_guard protege rol y permisos

-- ---------- invitations ----------
create policy invitations_admin on public.invitations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- catálogo ----------
create policy catalog_read  on public.catalog_items for select to authenticated
  using (public.app_role() in ('admin', 'socio', 'cliente'));
create policy catalog_admin on public.catalog_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- cuentas ----------
create policy accounts_admin on public.accounts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- pilotos ----------
create policy pilots_admin on public.pilots for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy pilots_socio_read on public.pilots for select to authenticated
  using (public.app_role() = 'socio');

create policy pilot_categories_admin on public.pilot_categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy pilot_categories_socio_read on public.pilot_categories for select to authenticated
  using (public.app_role() = 'socio');

-- ---------- cobros (solo admin en etapa 1) ----------
create policy charges_admin on public.charges for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy payments_admin on public.payments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy payment_allocations_admin on public.payment_allocations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- Funciones internas: no se llaman desde la app ----------
revoke execute on function public.apply_invitations(uuid)  from public, anon, authenticated;
revoke execute on function public.refresh_charge_paid(uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user()         from public, anon, authenticated;
revoke execute on function public.handle_new_invitation()   from public, anon, authenticated;
revoke execute on function public.register_payment(uuid, bigint, public.currency_code, public.payment_method, numeric, date, text, text, text) from public, anon;
revoke execute on function public.generate_monthly_charges(date) from public, anon;
grant  execute on function public.register_payment(uuid, bigint, public.currency_code, public.payment_method, numeric, date, text, text, text) to authenticated;
grant  execute on function public.generate_monthly_charges(date) to authenticated;

-- >>> 20261205000500_storage.sql
-- =====================================================================
-- Etapa 1 · Storage: comprobantes de pago (bucket privado)
-- Ruta de cada archivo: {account_id}/{archivo}
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy receipts_admin_all on storage.objects for all to authenticated
  using (bucket_id = 'receipts' and public.is_admin())
  with check (bucket_id = 'receipts' and public.is_admin());

-- >>> 20261205000600_cron.sql
-- =====================================================================
-- Etapa 1 · Tarea programada: mensualidades
-- Corre TODOS los días a las 6:05 a.m. hora de Costa Rica (12:05 UTC).
-- Como la función es idempotente, el día 1 crea las mensualidades del mes
-- y los demás días solo agrega las de pilotos nuevos o reactivados.
-- =====================================================================

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;

    perform cron.unschedule(jobid) from cron.job where jobname = 'generar-mensualidades';
    perform cron.schedule(
      'generar-mensualidades',
      '5 12 * * *',
      'select public.generate_monthly_charges()'
    );
  else
    raise notice 'pg_cron no está disponible: la tarea programada no se creó.';
  end if;
end $$;

-- >>> 20261205000700_datos_iniciales.sql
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
