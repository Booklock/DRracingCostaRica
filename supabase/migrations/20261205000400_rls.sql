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
