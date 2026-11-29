-- Existing visits and bookings retain their original edition. Old clients default to 1.
set local lock_timeout = '3s';
alter table public.portada_visitas_v1 add column edicion smallint not null default 1 check(edicion in (1,2));

create function public.resultados_portadas_por_edicion()
returns table (edicion smallint, variante text, navegadores bigint, compradores bigint, reservas_pagadas bigint)
language sql stable security invoker set search_path = '' as $$
  with paid as (
    select r.id, r.metadata->>'portada_visita_v1' as visit_id
    from public.reservas r
    where r.metadata ? 'portada_visita_v1' and r.metadata->>'measurement_consent'='granted'
      and coalesce(r.metadata->>'analytics_test','false')='false'
      and coalesce(r.metadata->>'is_test','false')='false'
      and r.fuente='WEB_NEW_PRICING' and r.deleted_at is null
      and r.estado not in ('cancelada','expirada','rechazado','bloqueado','suspendido','papelera')
      and r.total>500 and r.monto_pagado>0 and r.monto_pagado<=r.total
      and (
        (exists (select 1 from public.webpay_intentos w where w.reserva_id=r.id and w.estado='registrado')
         and exists (select 1 from public.analytics_entregas a where a.reserva_id=r.id and a.destino='ga4'
           and coalesce(a.detalle,'') not in ('consent_not_granted','test_or_invalid_reservation','non_production_deployment','recovered_webpay')))
        or exists (select 1 from public.pagos_admin_operaciones p where p.reserva_id=r.id and p.metodo='transferencia' and p.monto>0)
      )
  )
  select rounds.edicion, arm, count(distinct v.id), count(distinct v.id) filter(where p.id is not null), count(distinct p.id)
  from (values ('A'),('B')) arms(arm)
  cross join (values (1::smallint),(2::smallint)) rounds(edicion)
  left join public.portada_visitas_v1 v on v.variant=arm and v.edicion=rounds.edicion and not v.withdrawn
  left join paid p on p.visit_id=v.id::text
  group by rounds.edicion, arm order by rounds.edicion desc, arm
$$;
revoke all on function public.resultados_portadas_por_edicion() from public, anon, authenticated;
grant execute on function public.resultados_portadas_por_edicion() to service_role;

create or replace function public.resultados_portadas_v1()
returns table (variante text, navegadores bigint, compradores bigint, reservas_pagadas bigint)
language sql stable security invoker set search_path = '' as $$
  select r.variante, r.navegadores, r.compradores, r.reservas_pagadas
  from public.resultados_portadas_por_edicion() r where r.edicion=1 order by r.variante
$$;
