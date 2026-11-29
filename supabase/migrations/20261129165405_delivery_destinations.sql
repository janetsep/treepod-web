-- Extend the internal ledger only. No reservation writes, backfill or outbound jobs.
begin;
set local lock_timeout = '3s';
alter table public.analytics_entregas
  drop constraint analytics_entregas_destino_check,
  drop constraint analytics_entregas_estado_check,
  add constraint analytics_entregas_destino_check check (destino in ('ga4','meta')),
  add constraint analytics_entregas_estado_check check (estado in
    ('pending','http_accepted','validated','missing_configuration','failed','excluded'));
commit;
