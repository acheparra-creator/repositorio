-- Esquema de la app del condominio (Supabase / Postgres 15+).
-- Un solo condominio. Dinero en centavos (MXN). Fechas en timestamptz (UTC);
-- la hora local del condominio es America/Mexico_City.
-- Acceso: Row Level Security en todas las tablas. Las operaciones delicadas
-- (validar un QR, cancelar una alerta) van por funciones SECURITY DEFINER.

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- ---------------------------------------------------------------- personas

create table perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  telefono text,
  foto_url text,
  rol text not null default 'residente'
    check (rol in ('admin','comite','guardia','residente')),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table unidades (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,           -- '1', '7', '8' ... '61'
  indiviso_pct numeric(6,3),
  referencia_pago text unique,           -- referencia propia para depósitos
  notas text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Quién vive o responde por cada unidad. Una persona puede estar en varias
-- (dueño de 7 y 8). Solo el titular paga, vota y autoriza a los demás.
create table membresias (
  id uuid primary key default gen_random_uuid(),
  unidad_id uuid not null references unidades(id) on delete cascade,
  perfil_id uuid not null references perfiles(id) on delete cascade,
  tipo text not null
    check (tipo in ('titular','familiar','encargado','inquilino')),
  puede_generar_pases boolean not null default true,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  unique (unidad_id, perfil_id)
);
create unique index un_titular_por_unidad on membresias (unidad_id)
  where tipo = 'titular' and activa;
create index on membresias (perfil_id);

-- ---------------------------------------------------------------- finanzas

create table cargos (
  id uuid primary key default gen_random_uuid(),
  unidad_id uuid not null references unidades(id) on delete restrict,
  tipo text not null
    check (tipo in ('ordinaria','extraordinaria','recargo','multa','otro')),
  concepto text not null,
  periodo date,                          -- primer día del mes que cubre
  monto_centavos bigint not null check (monto_centavos > 0),
  vence_el date not null,
  cancelado_el timestamptz,
  creado_por uuid references perfiles(id) on delete set null,
  created_at timestamptz not null default now()
);
-- una sola cuota ordinaria por unidad y mes
create unique index un_ordinaria_por_mes on cargos (unidad_id, periodo)
  where tipo = 'ordinaria' and cancelado_el is null;
create index on cargos (unidad_id, vence_el);

create table pagos (
  id uuid primary key default gen_random_uuid(),
  unidad_id uuid not null references unidades(id) on delete restrict,
  monto_centavos bigint not null check (monto_centavos > 0),
  pagado_el date not null,
  metodo text not null
    check (metodo in ('transferencia','deposito','efectivo','tarjeta')),
  referencia text,
  comprobante bytea,                     -- imagen reducida en el teléfono o PDF
  comprobante_tipo text check (comprobante_tipo in ('image/jpeg','image/png','application/pdf')),
  estado text not null default 'pendiente'
    check (estado in ('pendiente','aprobado','rechazado')),
  motivo_rechazo text,
  subido_por uuid references perfiles(id) on delete set null,
  revisado_por uuid references perfiles(id) on delete set null,
  revisado_el timestamptz,
  created_at timestamptz not null default now(),
  check (comprobante is null or (comprobante_tipo is not null and octet_length(comprobante) <= 1048576)),
  check (estado <> 'rechazado' or motivo_rechazo is not null)
);
create index on pagos (unidad_id, pagado_el);
create index on pagos (estado) where estado = 'pendiente';

-- Qué parte de un pago cubre qué cargo (permite parciales y adelantos).
create table aplicaciones_pago (
  pago_id uuid not null references pagos(id) on delete cascade,
  cargo_id uuid not null references cargos(id) on delete restrict,
  monto_centavos bigint not null check (monto_centavos > 0),
  primary key (pago_id, cargo_id)
);
create index on aplicaciones_pago (cargo_id);

create table egresos (
  id uuid primary key default gen_random_uuid(),
  concepto text not null,
  categoria text not null,
  proveedor text,
  monto_centavos bigint not null check (monto_centavos > 0),
  pagado_el date not null,
  factura bytea,
  factura_tipo text check (factura_tipo in ('image/jpeg','image/png','application/pdf')),
  registrado_por uuid references perfiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (factura is null or (factura_tipo is not null and octet_length(factura) <= 1048576))
);
create index on egresos (pagado_el);


-- ---------------------------------------------------------------- comunicación

create table avisos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  cuerpo text not null,
  adjunto_path text,
  publicado_por uuid references perfiles(id) on delete set null,
  publicado_el timestamptz not null default now()
);
create index on avisos (publicado_el desc);

create table lecturas_aviso (
  aviso_id uuid not null references avisos(id) on delete cascade,
  perfil_id uuid not null references perfiles(id) on delete cascade,
  leido_el timestamptz not null default now(),
  primary key (aviso_id, perfil_id)
);

create table encuestas (
  id uuid primary key default gen_random_uuid(),
  pregunta text not null,
  opciones text[] not null check (array_length(opciones, 1) >= 2),
  cierra_el timestamptz not null,
  creada_por uuid references perfiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- un voto por unidad, lo emite el titular
create table votos (
  encuesta_id uuid not null references encuestas(id) on delete cascade,
  unidad_id uuid not null references unidades(id) on delete cascade,
  opcion int not null check (opcion >= 0),
  emitido_por uuid not null references perfiles(id) on delete restrict,
  emitido_el timestamptz not null default now(),
  primary key (encuesta_id, unidad_id)
);

-- ---------------------------------------------------------------- reservas y tickets

create table areas_comunes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  reglas text,
  requiere_aprobacion boolean not null default false,
  activa boolean not null default true
);

create table reservas (
  id uuid primary key default gen_random_uuid(),
  area_id uuid not null references areas_comunes(id) on delete cascade,
  unidad_id uuid not null references unidades(id) on delete cascade,
  reservada_por uuid not null references perfiles(id) on delete restrict,
  inicio timestamptz not null,
  fin timestamptz not null,
  estado text not null default 'confirmada'
    check (estado in ('pendiente','confirmada','cancelada','rechazada')),
  created_at timestamptz not null default now(),
  check (fin > inicio),
  -- dos reservas activas no pueden traslaparse en la misma área
  exclude using gist (area_id with =, tstzrange(inicio, fin) with &&)
    where (estado in ('pendiente','confirmada'))
);
create index on reservas (unidad_id);

create table tickets (
  id uuid primary key default gen_random_uuid(),
  unidad_id uuid references unidades(id) on delete set null,
  abierto_por uuid not null references perfiles(id) on delete restrict,
  categoria text not null
    check (categoria in ('mantenimiento','seguridad','queja','sugerencia','otro')),
  descripcion text not null,
  estado text not null default 'abierto'
    check (estado in ('abierto','en_proceso','cerrado')),
  asignado_a uuid references perfiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on tickets (estado, created_at);
create index on tickets (abierto_por);

create table ticket_mensajes (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references tickets(id) on delete cascade,
  autor_id uuid not null references perfiles(id) on delete restrict,
  texto text not null,
  adjuntos text[] not null default '{}',   -- fotos o videos en Storage
  created_at timestamptz not null default now()
);
create index on ticket_mensajes (ticket_id, created_at);

-- ---------------------------------------------------------------- seguridad: pases y accesos

-- Pase de acceso. El QR solo lleva un token al azar; aquí se guarda su hash.
--   unico:      visita, un uso, vigencia corta
--   recurrente: trabajador, ciertos días y horario, con foto obligatoria
create table pases (
  id uuid primary key default gen_random_uuid(),
  unidad_id uuid not null references unidades(id) on delete cascade,
  creado_por uuid not null references perfiles(id) on delete restrict,
  tipo text not null check (tipo in ('unico','recurrente')),
  nombre_visitante text not null,
  motivo text,                            -- visita, limpieza, jardinería, obra...
  foto bytea,                             -- JPEG/PNG reducido en el teléfono (< 200 KB)
  foto_tipo text check (foto_tipo in ('image/jpeg','image/png')),
  placa text,
  token_hash bytea not null unique,
  valido_desde timestamptz not null,
  valido_hasta timestamptz not null,
  dias_semana int[],                      -- 1 = lunes ... 7 = domingo (ISO)
  hora_inicio time,
  hora_fin time,
  usos_max int,                           -- null = sin límite (recurrente)
  usos int not null default 0,
  revocado_el timestamptz,
  created_at timestamptz not null default now(),
  check (valido_hasta > valido_desde),
  check (octet_length(foto) <= 204800),
  check (tipo = 'unico' or (foto is not null and dias_semana is not null
                            and hora_inicio is not null and hora_fin is not null)),
  check (tipo = 'recurrente' or usos_max is not null)
);
create index on pases (unidad_id, valido_hasta);

create table accesos (
  id uuid primary key default gen_random_uuid(),
  pase_id uuid references pases(id) on delete set null,
  unidad_id uuid references unidades(id) on delete set null,
  guardia_id uuid not null references perfiles(id) on delete restrict,
  sentido text not null check (sentido in ('entrada','salida')),
  metodo text not null check (metodo in ('qr','manual')),
  nombre text not null,
  placa text,
  resultado text not null check (resultado in ('permitido','rechazado')),
  motivo_rechazo text,
  ocurrio_el timestamptz not null default now()
);
create index on accesos (ocurrio_el desc);
create index on accesos (unidad_id, ocurrio_el desc);

-- ---------------------------------------------------------------- seguridad: botón de pánico

create table alertas_panico (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references perfiles(id) on delete restrict,
  unidad_id uuid references unidades(id) on delete set null,
  tipo text not null default 'emergencia'
    check (tipo in ('emergencia','intruso','medica','incendio')),
  lat double precision,
  lng double precision,
  estado text not null default 'activa'
    check (estado in ('activa','atendida','falsa','cancelada')),
  atendida_por uuid references perfiles(id) on delete set null,
  nota text,
  created_at timestamptz not null default now(),
  cerrada_el timestamptz
);
-- una sola alerta activa por persona (evita ráfagas)
create unique index un_alerta_activa on alertas_panico (perfil_id) where estado = 'activa';
create index on alertas_panico (created_at desc);

create table suscripciones_push (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references perfiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index on suscripciones_push (perfil_id);

-- ---------------------------------------------------------------- funciones de apoyo

create function mi_rol() returns text
language sql stable security definer set search_path = public as $$
  select rol from perfiles where id = auth.uid() and activo
$$;

create function es_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(mi_rol() in ('admin','comite'), false)
$$;

create function es_guardia() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(mi_rol() = 'guardia', false)
$$;

create function es_de_unidad(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membresias m join perfiles p on p.id = m.perfil_id
                 where m.unidad_id = u and m.perfil_id = auth.uid()
                   and m.activa and p.activo)
$$;

create function es_titular(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membresias
                 where unidad_id = u and perfil_id = auth.uid()
                   and tipo = 'titular' and activa)
$$;

-- Crea un pase y devuelve el token en claro UNA sola vez (va al QR).
create function crear_pase(
  p_unidad uuid, p_tipo text, p_nombre text, p_motivo text,
  p_desde timestamptz, p_hasta timestamptz,
  p_dias int[] default null, p_hora_inicio time default null,
  p_hora_fin time default null, p_foto bytea default null, p_placa text default null,
  p_foto_tipo text default null
) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_token text := encode(gen_random_bytes(24), 'base64');
begin
  if not exists (select 1 from membresias
                 where unidad_id = p_unidad and perfil_id = auth.uid()
                   and activa and puede_generar_pases) then
    raise exception 'sin permiso para crear pases de esta unidad';
  end if;
  if p_tipo = 'unico' and p_hasta - p_desde > interval '24 hours' then
    raise exception 'un pase de visita dura máximo 24 horas';
  end if;
  if p_tipo = 'recurrente' and p_hasta - p_desde > interval '366 days' then
    raise exception 'un pase de trabajador dura máximo un año';
  end if;
  insert into pases (unidad_id, creado_por, tipo, nombre_visitante, motivo,
                     foto, foto_tipo, placa, token_hash, valido_desde, valido_hasta,
                     dias_semana, hora_inicio, hora_fin, usos_max)
  values (p_unidad, auth.uid(), p_tipo, p_nombre, p_motivo, p_foto, p_foto_tipo, p_placa,
          digest(v_token, 'sha256'), p_desde, p_hasta, p_dias,
          p_hora_inicio, p_hora_fin, case when p_tipo = 'unico' then 1 end);
  return v_token;
end $$;

-- El guardia escanea: valida, registra el acceso y devuelve a quién dejar pasar.
create function validar_pase(p_token text, p_sentido text default 'entrada')
returns table (permitido boolean, motivo text, nombre text, unidad text,
               pase_id uuid, tiene_foto boolean, tipo text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  v pases%rowtype;
  v_local timestamp := now() at time zone 'America/Mexico_City';
  v_motivo text;
begin
  if not es_guardia() then
    raise exception 'solo la caseta valida pases';
  end if;
  select * into v from pases where token_hash = digest(p_token, 'sha256') for update;
  if not found then
    insert into accesos (guardia_id, sentido, metodo, nombre, resultado, motivo_rechazo)
    values (auth.uid(), p_sentido, 'qr', 'desconocido', 'rechazado', 'QR inválido');
    return query select false, 'QR inválido'::text, null::text, null::text, null::uuid, false, null::text;
    return;
  end if;

  v_motivo := case
    when v.revocado_el is not null then 'pase revocado'
    when now() < v.valido_desde then 'todavía no es válido'
    when now() > v.valido_hasta then 'pase vencido'
    when p_sentido = 'entrada' and v.usos_max is not null and v.usos >= v.usos_max
      then 'pase ya usado'
    when v.tipo = 'recurrente' and not (extract(isodow from v_local)::int = any (v.dias_semana))
      then 'hoy no le toca'
    when v.tipo = 'recurrente' and not (v_local::time between v.hora_inicio and v.hora_fin)
      then 'fuera de horario'
    else null end;

  insert into accesos (pase_id, unidad_id, guardia_id, sentido, metodo, nombre, placa,
                       resultado, motivo_rechazo)
  values (v.id, v.unidad_id, auth.uid(), p_sentido, 'qr', v.nombre_visitante, v.placa,
          case when v_motivo is null then 'permitido' else 'rechazado' end, v_motivo);

  if v_motivo is null and p_sentido = 'entrada' then
    update pases set usos = usos + 1 where id = v.id;
  end if;

  return query select v_motivo is null, coalesce(v_motivo, 'adelante'),
    v.nombre_visitante, (select numero from unidades where id = v.unidad_id),
    v.id, v.foto is not null, v.tipo;
end $$;

-- Genera un QR nuevo para un pase vigente e invalida el anterior.
-- Así el token nunca se guarda en claro y el residente puede volver a compartirlo.
create function rotar_token_pase(p_pase uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_token text := encode(gen_random_bytes(24), 'base64');
begin
  update pases set token_hash = digest(v_token, 'sha256')
   where id = p_pase and revocado_el is null and valido_hasta > now()
     and exists (select 1 from membresias
                 where unidad_id = pases.unidad_id and perfil_id = auth.uid()
                   and activa and puede_generar_pases);
  if not found then raise exception 'pase no encontrado, vencido o sin permiso'; end if;
  return v_token;
end $$;

-- Quien activó la alerta puede marcarla como falsa; la caseta o el staff la cierran.
create function cerrar_alerta(p_alerta uuid, p_estado text, p_nota text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_estado not in ('atendida','falsa','cancelada') then
    raise exception 'estado inválido';
  end if;
  update alertas_panico
     set estado = p_estado, nota = p_nota, cerrada_el = now(),
         atendida_por = case when perfil_id = auth.uid() then atendida_por else auth.uid() end
   where id = p_alerta and estado = 'activa'
     and (perfil_id = auth.uid() or es_guardia() or es_staff());
  if not found then raise exception 'alerta no encontrada o ya cerrada'; end if;
end $$;

-- Saldo por unidad: cargos vigentes menos pagos aprobados.
create view saldos_unidad with (security_invoker = true) as
select u.id as unidad_id, u.numero,
  (coalesce((select sum(c.monto_centavos) from cargos c
            where c.unidad_id = u.id and c.cancelado_el is null), 0)
  - coalesce((select sum(p.monto_centavos) from pagos p
              where p.unidad_id = u.id and p.estado = 'aprobado'), 0))::bigint
  as saldo_centavos
from unidades u
where es_de_unidad(u.id) or es_staff();

-- El guardia toma la alerta ("voy en camino") sin cerrarla.
create function tomar_alerta(p_alerta uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (es_guardia() or es_staff()) then raise exception 'solo caseta o comité'; end if;
  update alertas_panico set atendida_por = auth.uid()
   where id = p_alerta and estado = 'activa';
  if not found then raise exception 'alerta no encontrada o ya cerrada'; end if;
end $$;

-- Quien disparó la alerta indica el tipo después de enviarla (no la retrasa).
create function tipo_alerta(p_alerta uuid, p_tipo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update alertas_panico set tipo = p_tipo
   where id = p_alerta and perfil_id = auth.uid() and estado = 'activa';
  if not found then raise exception 'alerta no encontrada'; end if;
end $$;

-- Aviso en vivo: cada cambio en alertas o accesos notifica a la app (LISTEN/NOTIFY).
-- El aviso no lleva datos personales; la app vuelve a consultar con RLS.
create function avisar_cambio() returns trigger
language plpgsql as $$
begin
  perform pg_notify(tg_table_name, coalesce(new.id, old.id)::text);
  return null;
end $$;
create trigger alertas_aviso after insert or update on alertas_panico
  for each row execute function avisar_cambio();
create trigger accesos_aviso after insert on accesos
  for each row execute function avisar_cambio();

-- ---------------------------------------------------------------- RLS

alter table perfiles enable row level security;
alter table unidades enable row level security;
alter table membresias enable row level security;
alter table cargos enable row level security;
alter table pagos enable row level security;
alter table aplicaciones_pago enable row level security;
alter table egresos enable row level security;
alter table avisos enable row level security;
alter table lecturas_aviso enable row level security;
alter table encuestas enable row level security;
alter table votos enable row level security;
alter table areas_comunes enable row level security;
alter table reservas enable row level security;
alter table tickets enable row level security;
alter table ticket_mensajes enable row level security;
alter table pases enable row level security;
alter table accesos enable row level security;
alter table alertas_panico enable row level security;
alter table suscripciones_push enable row level security;

-- perfiles: cada quien el suyo; staff y guardia ven a todos (para identificar)
create policy perfiles_ver on perfiles for select
  using (id = auth.uid() or es_staff() or es_guardia());
create policy perfiles_editar_propio on perfiles for update
  using (id = auth.uid()) with check (id = auth.uid() and rol = mi_rol());
create policy perfiles_staff on perfiles for all using (mi_rol() = 'admin');

-- unidades: todos los usuarios activos ven la lista de números
create policy unidades_ver on unidades for select using (mi_rol() is not null);
create policy unidades_admin on unidades for all using (mi_rol() = 'admin');

create policy membresias_ver on membresias for select
  using (perfil_id = auth.uid() or es_titular(unidad_id) or es_staff() or es_guardia());
create policy membresias_titular on membresias for all
  using (es_titular(unidad_id) and tipo <> 'titular')
  with check (es_titular(unidad_id) and tipo <> 'titular');
create policy membresias_admin on membresias for all using (mi_rol() = 'admin');

-- finanzas: cada unidad ve lo suyo; staff ve y gestiona todo
create policy cargos_ver on cargos for select using (es_de_unidad(unidad_id) or es_staff());
create policy cargos_admin on cargos for all using (mi_rol() = 'admin');

create policy pagos_ver on pagos for select using (es_de_unidad(unidad_id) or es_staff());
create policy pagos_subir on pagos for insert
  with check (es_de_unidad(unidad_id) and estado = 'pendiente' and subido_por = auth.uid());
create policy pagos_admin on pagos for all using (mi_rol() = 'admin');

create policy aplicaciones_ver on aplicaciones_pago for select using (
  es_staff() or exists (select 1 from pagos p where p.id = pago_id and es_de_unidad(p.unidad_id)));
create policy aplicaciones_admin on aplicaciones_pago for all using (mi_rol() = 'admin');

-- transparencia: todos los residentes ven los egresos
create policy egresos_ver on egresos for select using (mi_rol() in ('admin','comite','residente'));
create policy egresos_admin on egresos for all using (mi_rol() = 'admin');

create policy avisos_ver on avisos for select using (mi_rol() is not null);
create policy avisos_staff on avisos for all using (es_staff());
create policy lecturas_propias on lecturas_aviso for all
  using (perfil_id = auth.uid()) with check (perfil_id = auth.uid());
create policy lecturas_staff on lecturas_aviso for select using (es_staff());

create policy encuestas_ver on encuestas for select using (mi_rol() is not null);
create policy encuestas_staff on encuestas for all using (es_staff());
create policy votos_ver on votos for select using (es_de_unidad(unidad_id) or es_staff());
create policy votos_emitir on votos for insert with check (
  es_titular(unidad_id) and emitido_por = auth.uid()
  and exists (select 1 from encuestas e where e.id = encuesta_id and e.cierra_el > now()));

create policy areas_ver on areas_comunes for select using (mi_rol() is not null);
create policy areas_admin on areas_comunes for all using (mi_rol() = 'admin');
-- todos ven la ocupación (calendario único); solo la unidad gestiona la suya
create policy reservas_ver on reservas for select using (mi_rol() is not null);
create policy reservas_crear on reservas for insert
  with check (es_de_unidad(unidad_id) and reservada_por = auth.uid());
create policy reservas_cancelar on reservas for update
  using (es_de_unidad(unidad_id)) with check (estado = 'cancelada');
create policy reservas_staff on reservas for all using (es_staff());

create policy tickets_ver on tickets for select
  using (abierto_por = auth.uid() or es_de_unidad(unidad_id) or es_staff());
create policy tickets_crear on tickets for insert
  with check (abierto_por = auth.uid() and (unidad_id is null or es_de_unidad(unidad_id)));
create policy tickets_staff on tickets for all using (es_staff());
create policy mensajes_ver on ticket_mensajes for select using (
  exists (select 1 from tickets t where t.id = ticket_id));   -- hereda la RLS de tickets
create policy mensajes_crear on ticket_mensajes for insert with check (
  autor_id = auth.uid() and exists (select 1 from tickets t where t.id = ticket_id));

-- pases: se crean solo con crear_pase(); la unidad ve y revoca los suyos
create policy pases_ver on pases for select
  using (es_de_unidad(unidad_id) or es_guardia() or es_staff());
create policy pases_revocar on pases for update
  using (es_de_unidad(unidad_id) or es_staff());

-- accesos: la caseta registra entradas manuales; la unidad ve su bitácora
create policy accesos_ver on accesos for select
  using (es_de_unidad(unidad_id) or es_guardia() or es_staff());
create policy accesos_manual on accesos for insert
  with check (es_guardia() and guardia_id = auth.uid() and metodo = 'manual');

-- alertas: cualquier residente activo dispara; todos ven las activas
create policy alertas_crear on alertas_panico for insert with check (
  perfil_id = auth.uid() and estado = 'activa'
  and (unidad_id is null or es_de_unidad(unidad_id)));
create policy alertas_ver on alertas_panico for select using (mi_rol() is not null);

create policy push_propias on suscripciones_push for all
  using (perfil_id = auth.uid()) with check (perfil_id = auth.uid());

-- columnas que un residente nunca debe tocar en pases (solo revocar)
revoke update on pases from authenticated;
grant update (revocado_el) on pases to authenticated;

-- ============================================================
-- Intentos de entrada con código por correo (freno a adivinar códigos).
-- Solo el servidor la usa; ningún usuario la ve.
-- ============================================================
create table intentos_entrada (
  id bigint generated always as identity primary key,
  email_hash text not null,            -- sha256 del correo en minúsculas, nunca el correo
  tipo text not null check (tipo in ('envio', 'codigo')),
  ok boolean not null default false,
  creado_el timestamptz not null default now()
);
create index on intentos_entrada (email_hash, creado_el desc);
alter table intentos_entrada enable row level security;   -- sin políticas: nadie con rol authenticated/anon
revoke all on intentos_entrada from public;


-- ============================================================
-- Finanzas: ajustes, estado de cada cargo, cuotas y aplicación de pagos.
-- Regla: un pago aprobado se aplica a los cargos más antiguos primero;
-- lo que sobra queda a favor y se aplica a los cargos que se emitan después.
-- ============================================================
create table ajustes (
  id int primary key default 1 check (id = 1),     -- una sola fila
  cuota_centavos bigint not null default 0 check (cuota_centavos >= 0),
  dia_vence int not null default 10 check (dia_vence between 1 and 28),
  banco text,
  clabe text check (clabe is null or clabe ~ '^[0-9]{18}$'),
  titular_cuenta text,
  updated_at timestamptz not null default now()
);
insert into ajustes (id) values (1);
alter table ajustes enable row level security;
create policy ajustes_ver on ajustes for select using (mi_rol() in ('admin','comite','residente'));
create policy ajustes_admin on ajustes for update using (mi_rol() = 'admin') with check (mi_rol() = 'admin');

-- Cuánto falta de cada cargo. Hereda la RLS de cargos.
create view cargos_estado with (security_invoker = true) as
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
create function aplicar_credito(p_unidad uuid) returns void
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
create function emitir_cuotas(p_periodo date) returns int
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
create function crear_cargo(p_unidades uuid[], p_tipo text, p_concepto text, p_monto bigint, p_vence date)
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
create function cancelar_cargo(p_cargo uuid) returns void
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
create function revisar_pago(p_pago uuid, p_aprobar boolean, p_motivo text default null) returns void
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
create function registrar_pago(p_unidad uuid, p_monto bigint, p_fecha date, p_metodo text, p_referencia text)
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
create function resumen_finanzas(p_desde date, p_hasta date)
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

-- ============================================================
-- Avisos y reservas: reglas de cada área y lectura de avisos por casa.
-- ============================================================
alter table avisos add column if not exists importante boolean not null default false;

alter table areas_comunes add column if not exists hora_abre time not null default '08:00';
alter table areas_comunes add column if not exists hora_cierra time not null default '22:00';
alter table areas_comunes add column if not exists max_horas int not null default 5 check (max_horas between 1 and 16);
alter table areas_comunes add column if not exists anticipacion_dias int not null default 60 check (anticipacion_dias between 1 and 365);
alter table areas_comunes add column if not exists bloquear_morosos boolean not null default false;
do $$ begin
  alter table areas_comunes add constraint areas_horario check (hora_cierra > hora_abre);
exception when duplicate_object then null; end $$;

alter table reservas add column if not exists nota text check (length(nota) <= 200);   -- para la caseta: "cumpleaños, 20 invitados"
alter table reservas add column if not exists motivo_rechazo text;

-- Reglas al reservar. El staff puede saltárselas (reservas de mantenimiento, eventos del condominio).
create or replace function validar_reserva() returns trigger
language plpgsql security definer set search_path = public as $$
declare a areas_comunes; ini timestamp; fin timestamp;
begin
  select * into a from areas_comunes where id = new.area_id;
  if a.id is null or not a.activa then raise exception 'esa área no está disponible'; end if;
  new.estado := case when a.requiere_aprobacion then 'pendiente' else 'confirmada' end;
  if es_staff() then new.estado := 'confirmada'; return new; end if;
  ini := new.inicio at time zone 'America/Mexico_City';
  fin := new.fin at time zone 'America/Mexico_City';
  if new.inicio <= now() then raise exception 'elige una hora que no haya pasado'; end if;
  if new.inicio > now() + make_interval(days => a.anticipacion_dias) then
    raise exception 'solo se puede reservar con % días de anticipación como máximo', a.anticipacion_dias; end if;
  if new.fin - new.inicio > make_interval(hours => a.max_horas) then
    raise exception 'máximo % horas por reserva', a.max_horas; end if;
  if ini::date <> (fin - interval '1 second')::date or ini::time < a.hora_abre or fin::time > a.hora_cierra
     or fin::time = '00:00' then
    raise exception 'el horario permitido es de % a %', to_char(a.hora_abre, 'HH24:MI'), to_char(a.hora_cierra, 'HH24:MI'); end if;
  if a.bloquear_morosos and exists (select 1 from cargos_estado where unidad_id = new.unidad_id and estado = 'vencido') then
    raise exception 'la casa tiene pagos vencidos; ponte al corriente para reservar'; end if;
  return new;
end $$;
drop trigger if exists reservas_validar on reservas;
create trigger reservas_validar before insert on reservas for each row execute function validar_reserva();

-- Casas donde nadie ha leído un aviso (solo staff).
create or replace function casas_sin_leer(p_aviso uuid) returns table (numero text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not es_staff() then raise exception 'solo administración y comité'; end if;
  return query select u.numero from unidades u
    where exists (select 1 from membresias m join perfiles p on p.id = m.perfil_id
                  where m.unidad_id = u.id and m.activa and p.activo)
      and not exists (select 1 from membresias m join lecturas_aviso l on l.perfil_id = m.perfil_id
                      where m.unidad_id = u.id and m.activa and l.aviso_id = p_aviso)
    order by u.numero::int;
end $$;

-- ============================================================
-- Reportes con foto y familia de cada casa.
-- ============================================================
alter table tickets add column if not exists lugar text check (length(lugar) <= 80);
alter table ticket_mensajes add column if not exists autor_rol text;
alter table ticket_mensajes drop column if exists adjuntos;

create table if not exists ticket_fotos (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references tickets(id) on delete cascade,
  subida_por uuid not null references perfiles(id) on delete restrict,
  datos bytea not null check (octet_length(datos) <= 524288),   -- 512 KB, reducida en el teléfono
  tipo text not null check (tipo in ('image/jpeg','image/png')),
  created_at timestamptz not null default now()
);
create index if not exists ticket_fotos_ticket_idx on ticket_fotos (ticket_id);
alter table ticket_fotos enable row level security;
drop policy if exists fotos_ver on ticket_fotos;
create policy fotos_ver on ticket_fotos for select using (
  exists (select 1 from tickets t where t.id = ticket_id));          -- hereda la RLS de tickets
drop policy if exists fotos_subir on ticket_fotos;
create policy fotos_subir on ticket_fotos for insert with check (
  subida_por = auth.uid() and exists (select 1 from tickets t where t.id = ticket_id));
-- Máximo 6 fotos por reporte (en trigger: una política que cuenta su propia tabla se vuelve recursiva).
create or replace function limitar_fotos() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.ticket_id::text));
  if (select count(*) from ticket_fotos where ticket_id = new.ticket_id) >= 6 then
    raise exception 'el reporte ya tiene 6 fotos'; end if;
  return new;
end $$;
drop trigger if exists ticket_fotos_limite on ticket_fotos;
create trigger ticket_fotos_limite before insert on ticket_fotos for each row execute function limitar_fotos();

-- Quién responde: se guarda el rol para mostrar "Administración" sin revelar perfiles.
-- Cada mensaje nuevo sube el reporte en la lista.
create or replace function marcar_mensaje() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.autor_rol := mi_rol();
  update tickets set updated_at = now() where id = new.ticket_id;
  return new;
end $$;
drop trigger if exists ticket_mensajes_marcar on ticket_mensajes;
create trigger ticket_mensajes_marcar before insert on ticket_mensajes for each row execute function marcar_mensaje();

-- Quienes viven en la misma casa se ven entre sí (nombre y teléfono).
create or replace function comparte_casa(p_perfil uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membresias a join membresias b on a.unidad_id = b.unidad_id
                 where a.perfil_id = auth.uid() and a.activa and b.perfil_id = p_perfil and b.activa)
$$;
drop policy if exists perfiles_misma_casa on perfiles;
create policy perfiles_misma_casa on perfiles for select using (comparte_casa(id));
drop policy if exists membresias_misma_casa on membresias;
create policy membresias_misma_casa on membresias for select using (es_de_unidad(unidad_id));

-- El titular da de alta a su familia, encargado o inquilino (la cuenta de acceso ya existe).
create or replace function alta_familiar(p_unidad uuid, p_id uuid, p_nombre text, p_telefono text, p_tipo text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_titular(p_unidad) then raise exception 'solo el titular de la casa da de alta a su familia'; end if;
  if p_tipo not in ('familiar','encargado','inquilino') then raise exception 'tipo inválido'; end if;
  if coalesce(length(trim(p_nombre)), 0) < 3 then raise exception 'escribe el nombre completo'; end if;
  if (select count(*) from membresias where unidad_id = p_unidad and activa) >= 10 then
    raise exception 'la casa ya tiene 10 personas; da de baja a alguien primero'; end if;
  insert into perfiles (id, nombre, telefono, rol) values (p_id, trim(p_nombre), nullif(trim(p_telefono), ''), 'residente');
  insert into membresias (unidad_id, perfil_id, tipo) values (p_unidad, p_id, p_tipo);
end $$;

-- Dar de baja a alguien de la casa. Si ya no vive en ninguna otra, su cuenta queda inactiva.
create or replace function baja_familiar(p_membresia uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m membresias;
begin
  select * into m from membresias where id = p_membresia and activa;
  if m.id is null then raise exception 'no encontrado'; end if;
  if not (es_titular(m.unidad_id) or mi_rol() = 'admin') then raise exception 'solo el titular de la casa'; end if;
  if m.tipo = 'titular' then raise exception 'el titular solo lo cambia la administración'; end if;
  update membresias set activa = false, puede_generar_pases = false where id = m.id;
  if not exists (select 1 from membresias where perfil_id = m.perfil_id and activa) then
    update perfiles set activo = false where id = m.perfil_id and rol = 'residente';
  end if;
end $$;
