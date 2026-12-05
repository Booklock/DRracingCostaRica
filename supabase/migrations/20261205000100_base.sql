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
