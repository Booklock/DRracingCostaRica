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
