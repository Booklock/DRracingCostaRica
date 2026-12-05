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
