-- Actualiza una base que ya tiene 001 (o el esquema anterior más 001). Sin borrar datos; repetirla no hace daño.
begin;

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

commit;
