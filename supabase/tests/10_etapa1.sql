-- Pruebas de la etapa 1. Falla con una excepción si algo no cumple.
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- Usuarios
insert into public.invitations (email, role, full_name) values ('Mama@Example.com', 'admin', 'Admin Uno');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'mama@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'intruso@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'socio@example.com');
insert into public.invitations (email, role) values ('socio@example.com', 'socio');  -- usuario ya existente

do $$ begin
  assert (select role from public.profiles where email = 'mama@example.com') = 'admin', 'invitación admin';
  assert (select full_name from public.profiles where email = 'mama@example.com') = 'Admin Uno', 'nombre desde invitación';
  assert (select role from public.profiles where email = 'intruso@example.com') is null, 'sin invitación = sin rol';
  assert (select role from public.profiles where email = 'socio@example.com') = 'socio', 'invitación a usuario existente';
end $$;

-- ===== Como ADMIN =====
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \g /dev/null

insert into public.accounts (id, name, phone) values
  ('10000000-0000-0000-0000-000000000001', 'Responsable A', '88887777');
insert into public.pilots (id, account_id, first_name, plan_item_id, start_date, billing_day, billing_mode, monthly_override_cents)
select '20000000-0000-0000-0000-000000000001'::uuid, '10000000-0000-0000-0000-000000000001'::uuid, 'Piloto1',
       id, date '2026-11-01', 5, 'normal'::public.billing_mode, null::bigint from public.catalog_items where code = 'plan_competicion';
insert into public.pilots (id, account_id, first_name, plan_item_id, start_date, billing_mode, monthly_override_cents)
select '20000000-0000-0000-0000-000000000002'::uuid, '10000000-0000-0000-0000-000000000001'::uuid, 'Piloto2',
       id, date '2026-12-20', 'normal'::public.billing_mode, 97500::bigint from public.catalog_items where code = 'plan_recreativo';
insert into public.pilots (id, account_id, first_name, start_date, billing_mode)
values ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Exento', date '2026-01-10', 'exento');
insert into public.pilots (id, account_id, first_name, plan_item_id, start_date, billing_mode)
select '20000000-0000-0000-0000-000000000004'::uuid, '10000000-0000-0000-0000-000000000001'::uuid, 'Canje',
       id, date '2026-01-15', 'canje'::public.billing_mode from public.catalog_items where code = 'plan_recreativo';
insert into public.pilots (id, account_id, first_name, plan_item_id, start_date, billing_day)
select '20000000-0000-0000-0000-000000000005'::uuid, '10000000-0000-0000-0000-000000000001'::uuid, 'Tardio',
       id, date '2026-12-20', 5 from public.catalog_items where code = 'plan_recreativo';
insert into public.pilot_categories values
  ('20000000-0000-0000-0000-000000000001', 'Shifter'), ('20000000-0000-0000-0000-000000000002', 'VLR'),
  ('20000000-0000-0000-0000-000000000002', 'Mini');

do $$
declare n int; m int;
begin
  assert (select billing_day from public.pilots where first_name = 'Piloto2') = 20, 'día de cobro = día de ingreso';
  n := public.generate_monthly_charges(date '2026-12-01');
  assert n = 4, format('se esperaban 4 mensualidades, hubo %s', n);  -- Tardio entra después del día 5
  m := public.generate_monthly_charges(date '2026-12-01');
  assert m = 0, 'idempotente';
  assert (select amount_cents from public.charges where pilot_id = '20000000-0000-0000-0000-000000000002') = 97500, 'tarifa especial';
  assert (select due_date from public.charges where pilot_id = '20000000-0000-0000-0000-000000000002') = date '2026-12-20', 'vence el día del piloto';
  assert (select status from public.charges where pilot_id = '20000000-0000-0000-0000-000000000003') = 'exento', 'exento';
  assert (select amount_cents from public.charges where pilot_id = '20000000-0000-0000-0000-000000000003') = 0, 'exento en 0';
  assert (select status from public.charges where pilot_id = '20000000-0000-0000-0000-000000000004') = 'canje', 'canje';
  assert (select categories from public.pilots_overview where first_name = 'Piloto2') = '{VLR,Mini}', 'categorías';
end $$;

-- Pagos parciales: $750 → ₡135.000 (=$300) y luego $450
do $$
declare cid uuid; pid uuid;
begin
  select id into cid from public.charges where pilot_id = '20000000-0000-0000-0000-000000000001';
  perform public.register_payment(cid, 13500000, 'CRC', 'sinpe', 450, null, 'ABC123');
  assert (select status from public.charges where id = cid) = 'parcial', 'parcial';
  assert (select paid_cents from public.charges where id = cid) = 30000, 'conversión CRC→USD';
  assert (select balance_usd_cents from public.charges_overview where id = cid) = 45000, 'saldo';
  begin
    perform public.register_payment(cid, 99999, 'USD', 'efectivo');
    assert false, 'debió rechazar sobrepago';
  exception when raise_exception then null;
  end;
  pid := public.register_payment(cid, 45000, 'USD', 'transferencia');
  assert (select status from public.charges where id = cid) = 'pagado', 'pagado';
  delete from public.payments where id = pid;
  assert (select status from public.charges where id = cid) = 'parcial', 'borrar pago revierte estado';
  begin
    perform public.register_payment((select id from public.charges where status = 'exento'), 100, 'USD', 'efectivo');
    assert false, 'exento no se cobra';
  exception when raise_exception then null;
  end;
end $$;

-- ===== Como USUARIO SIN ROL =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \g /dev/null
do $$ begin
  assert (select count(*) from public.pilots) = 0, 'sin rol no ve pilotos';
  assert (select count(*) from public.charges_overview) = 0, 'sin rol no ve cobros';
  assert (select count(*) from public.settings) = 0, 'sin rol no ve configuración';
  update public.profiles set role = 'admin' where id = auth.uid();
  assert (select role from public.profiles where id = auth.uid()) is null, 'no puede darse rol';
  begin
    perform public.generate_monthly_charges();
    assert false, 'sin rol no genera';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.invitations (email, role) values ('x@example.com', 'admin');
    assert false, 'sin rol no invita';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ===== Como SOCIO =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false) \g /dev/null
do $$ begin
  assert (select count(*) from public.pilots_overview) = 5, 'socio ve pilotos';
  assert (select count(*) from public.charges) = 0, 'socio no ve cobros (etapa 1)';
  assert (select count(*) from public.accounts) = 0, 'socio no ve cuentas';
end $$;

reset role;
select 'OK: todas las pruebas de la etapa 1 pasaron' as resultado;
