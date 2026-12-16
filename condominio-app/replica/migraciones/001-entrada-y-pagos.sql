-- Actualiza una base cargada con una versión anterior de schema.sql (sin borrar datos).
-- Córrela una vez en Supabase > SQL Editor. Repetirla no hace daño.
begin;

-- columnas de archivos: de ruta en Storage a bytes en la base
alter table pagos drop column if exists comprobante_path;
alter table pagos add column if not exists comprobante bytea;
alter table pagos add column if not exists comprobante_tipo text check (comprobante_tipo in ('image/jpeg','image/png','application/pdf'));
alter table egresos drop column if exists factura_path;
alter table egresos add column if not exists factura bytea;
alter table egresos add column if not exists factura_tipo text check (factura_tipo in ('image/jpeg','image/png','application/pdf'));
do $$ begin
  alter table pagos add constraint pagos_comprobante_tamano check (comprobante is null or (comprobante_tipo is not null and octet_length(comprobante) <= 1048576));
  alter table pagos add constraint pagos_rechazo_con_motivo check (estado <> 'rechazado' or motivo_rechazo is not null);
  alter table egresos add constraint egresos_factura_tamano check (factura is null or (factura_tipo is not null and octet_length(factura) <= 1048576));
exception when duplicate_object then null; end $$;

drop view if exists saldos_unidad;
create view saldos_unidad with (security_invoker = true) as
select u.id as unidad_id, u.numero,
  (coalesce((select sum(c.monto_centavos) from cargos c
            where c.unidad_id = u.id and c.cancelado_el is null), 0)
  - coalesce((select sum(p.monto_centavos) from pagos p
              where p.unidad_id = u.id and p.estado = 'aprobado'), 0))::bigint
  as saldo_centavos
from unidades u
where es_de_unidad(u.id) or es_staff();

-- ============================================================
-- Intentos de entrada con código por correo (freno a adivinar códigos).
-- Solo el servidor la usa; ningún usuario la ve.
-- ============================================================
create table if not exists intentos_entrada (
  id bigint generated always as identity primary key,
  email_hash text not null,            -- sha256 del correo en minúsculas, nunca el correo
  tipo text not null check (tipo in ('envio', 'codigo')),
  ok boolean not null default false,
  creado_el timestamptz not null default now()
);
create index if not exists intentos_entrada_email_idx on intentos_entrada (email_hash, creado_el desc);
alter table intentos_entrada enable row level security;   -- sin políticas: nadie con rol authenticated/anon
revoke all on intentos_entrada from public;



-- ============================================================
-- Finanzas: ajustes, estado de cada cargo, cuotas y aplicación de pagos.
-- Regla: un pago aprobado se aplica a los cargos más antiguos primero;
-- lo que sobra queda a favor y se aplica a los cargos que se emitan después.
-- ============================================================
create table if not exists ajustes (
  id int primary key default 1 check (id = 1),     -- una sola fila
  cuota_centavos bigint not null default 0 check (cuota_centavos >= 0),
  dia_vence int not null default 10 check (dia_vence between 1 and 28),
  banco text,
  clabe text check (clabe is null or clabe ~ '^[0-9]{18}$'),
  titular_cuenta text,
  updated_at timestamptz not null default now()
);
insert into ajustes (id) values (1) on conflict do nothing;
alter table ajustes enable row level security;
drop policy if exists ajustes_ver on ajustes;
create policy ajustes_ver on ajustes for select using (mi_rol() in ('admin','comite','residente'));
drop policy if exists ajustes_admin on ajustes;
create policy ajustes_admin on ajustes for update using (mi_rol() = 'admin') with check (mi_rol() = 'admin');

-- Cuánto falta de cada cargo. Hereda la RLS de cargos.
create or replace view cargos_estado with (security_invoker = true) as
select c.id, c.unidad_id, u.numero, c.tipo, c.concepto, c.periodo, c.monto_centavos, c.vence_el,
  c.cancelado_el, c.created_at,
  coalesce(a.aplicado, 0)::bigint as aplicado_centavos,
  (c.monto_centavos - coalesce(a.aplicado, 0))::bigint as pendiente_centavos,
  case
    when c.cancelado_el is not null then 'cancelado'
    when coalesce(a.aplicado, 0) >= c.monto_centavos then 'pagado'
    when c.vence_el < (now() at time zone 'America/Mexico_City')::date then 'vencido'
    when coalesce(a.aplicado, 0) > 0 then 'parcial'
    else 'pendiente'
  end as estado
from cargos c
join unidades u on u.id = c.unidad_id
left join (select cargo_id, sum(monto_centavos) aplicado from aplicaciones_pago group by cargo_id) a
  on a.cargo_id = c.id;

-- Aplica el saldo a favor de una unidad a sus cargos pendientes (más antiguos primero).
-- Interna: la llaman las funciones de abajo, nunca un usuario directamente.
create or replace function aplicar_credito(p_unidad uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  p record; c record; resto bigint; toca bigint;
begin
  perform 1 from unidades where id = p_unidad for update;   -- una aplicación a la vez por unidad
  for p in
    select pg.id, pg.monto_centavos - coalesce((select sum(monto_centavos) from aplicaciones_pago ap where ap.pago_id = pg.id), 0) as libre
    from pagos pg where pg.unidad_id = p_unidad and pg.estado = 'aprobado'
    order by pg.pagado_el, pg.created_at
  loop
    resto := p.libre;
    continue when resto <= 0;
    for c in
      select ce.id, ce.pendiente_centavos from cargos_estado ce
      where ce.unidad_id = p_unidad and ce.cancelado_el is null and ce.pendiente_centavos > 0
      order by ce.vence_el, ce.created_at
    loop
      exit when resto <= 0;
      toca := least(resto, c.pendiente_centavos);
      insert into aplicaciones_pago (pago_id, cargo_id, monto_centavos) values (p.id, c.id, toca)
        on conflict (pago_id, cargo_id) do update set monto_centavos = aplicaciones_pago.monto_centavos + excluded.monto_centavos;
      resto := resto - toca;
    end loop;
  end loop;
end $$;
revoke execute on function aplicar_credito(uuid) from public;
do $$ begin   -- Supabase además la concede a anon y authenticated por omisión
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function aplicar_credito(uuid) from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke execute on function aplicar_credito(uuid) from authenticated; end if;
end $$;

-- Cuota ordinaria del mes para todas las casas. Repetirla no duplica.
create or replace function emitir_cuotas(p_periodo date) returns int
language plpgsql security definer set search_path = public as $$
declare a ajustes; n int; u record; mes date := date_trunc('month', p_periodo)::date;
begin
  if mi_rol() is distinct from 'admin' then raise exception 'solo la administración'; end if;
  select * into a from ajustes where id = 1;
  if a.cuota_centavos <= 0 then raise exception 'primero define el monto de la cuota'; end if;
  insert into cargos (unidad_id, tipo, concepto, periodo, monto_centavos, vence_el, creado_por)
  select id, 'ordinaria',
    'Cuota de mantenimiento ' || to_char(mes, 'MM/YYYY'),
    mes, a.cuota_centavos, mes + (a.dia_vence - 1), auth.uid()
  from unidades
  on conflict (unidad_id, periodo) where tipo = 'ordinaria' and cancelado_el is null do nothing;
  get diagnostics n = row_count;
  for u in select id from unidades loop perform aplicar_credito(u.id); end loop;
  return n;
end $$;

-- Cargo extraordinario (o multa u otro) a algunas casas; p_unidades null = todas.
create or replace function crear_cargo(p_unidades uuid[], p_tipo text, p_concepto text, p_monto bigint, p_vence date)
returns int
language plpgsql security definer set search_path = public as $$
declare n int; u record;
begin
  if mi_rol() is distinct from 'admin' then raise exception 'solo la administración'; end if;
  if p_tipo not in ('extraordinaria','multa','otro') then raise exception 'tipo de cargo inválido'; end if;
  if coalesce(length(trim(p_concepto)), 0) < 3 then raise exception 'escribe el concepto'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'el monto debe ser mayor a cero'; end if;
  insert into cargos (unidad_id, tipo, concepto, monto_centavos, vence_el, creado_por)
  select id, p_tipo, trim(p_concepto), p_monto, p_vence, auth.uid() from unidades
  where p_unidades is null or id = any(p_unidades);
  get diagnostics n = row_count;
  if n = 0 then raise exception 'elige al menos una casa'; end if;
  for u in select id from unidades where p_unidades is null or id = any(p_unidades) loop
    perform aplicar_credito(u.id);
  end loop;
  return n;
end $$;

-- Cancelar un cargo libera lo que tenía aplicado y lo reacomoda.
create or replace function cancelar_cargo(p_cargo uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_unidad uuid;
begin
  if mi_rol() is distinct from 'admin' then raise exception 'solo la administración'; end if;
  update cargos set cancelado_el = now() where id = p_cargo and cancelado_el is null
    returning unidad_id into v_unidad;
  if v_unidad is null then raise exception 'cargo no encontrado o ya cancelado'; end if;
  delete from aplicaciones_pago where cargo_id = p_cargo;
  perform aplicar_credito(v_unidad);
end $$;

-- Aprobar o rechazar un comprobante.
create or replace function revisar_pago(p_pago uuid, p_aprobar boolean, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_unidad uuid;
begin
  if mi_rol() is distinct from 'admin' then raise exception 'solo la administración'; end if;
  if not p_aprobar and coalesce(length(trim(p_motivo)), 0) < 3 then
    raise exception 'escribe el motivo del rechazo';
  end if;
  update pagos set estado = case when p_aprobar then 'aprobado' else 'rechazado' end,
    motivo_rechazo = case when p_aprobar then null else trim(p_motivo) end,
    revisado_por = auth.uid(), revisado_el = now()
  where id = p_pago and estado = 'pendiente'
  returning unidad_id into v_unidad;
  if v_unidad is null then raise exception 'pago no encontrado o ya revisado'; end if;
  if p_aprobar then perform aplicar_credito(v_unidad); end if;
end $$;

-- La administración registra un pago recibido en persona (queda aprobado).
create or replace function registrar_pago(p_unidad uuid, p_monto bigint, p_fecha date, p_metodo text, p_referencia text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if mi_rol() is distinct from 'admin' then raise exception 'solo la administración'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'el monto debe ser mayor a cero'; end if;
  insert into pagos (unidad_id, monto_centavos, pagado_el, metodo, referencia, estado, subido_por, revisado_por, revisado_el)
  values (p_unidad, p_monto, p_fecha, p_metodo, nullif(trim(p_referencia), ''), 'aprobado', auth.uid(), auth.uid(), now())
  returning id into v_id;
  perform aplicar_credito(p_unidad);
  return v_id;
end $$;

-- Transparencia: totales del periodo, sin datos de ninguna casa en particular.
create or replace function resumen_finanzas(p_desde date, p_hasta date)
returns table (ingresos_centavos bigint, egresos_centavos bigint, emitido_centavos bigint,
               adeudo_vencido_centavos bigint, casas_con_adeudo int, por_revisar int)
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(mi_rol(), '') not in ('admin','comite','residente') then raise exception 'sin permiso'; end if;
  return query select
    (select coalesce(sum(monto_centavos), 0)::bigint from pagos where estado = 'aprobado' and pagado_el between p_desde and p_hasta),
    (select coalesce(sum(monto_centavos), 0)::bigint from egresos where pagado_el between p_desde and p_hasta),
    (select coalesce(sum(monto_centavos), 0)::bigint from cargos where cancelado_el is null and coalesce(periodo, vence_el) between p_desde and p_hasta),
    (select coalesce(sum(pendiente_centavos), 0)::bigint from cargos_estado where estado = 'vencido'),
    (select count(distinct unidad_id)::int from cargos_estado where estado = 'vencido'),
    (select count(*)::int from pagos where estado = 'pendiente');
end $$;

commit;
