-- Actualiza una base que ya tiene 001 y 002. Sin borrar datos (salvo la columna adjuntos de ticket_mensajes, que la app nunca usó); repetirla no hace daño.
begin;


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

commit;
