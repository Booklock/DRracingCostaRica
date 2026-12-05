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
