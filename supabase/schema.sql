-- =====================================================================
--  PANEL DE ADMINISTRACIÓN · HERMANDAD SACRAMENTAL DE SANTA ÁNGELA
--  Esquema de base de datos para Supabase (PostgreSQL)
--
--  Cómo usarlo:
--    Supabase → SQL Editor → New query → pega este archivo entero → Run.
--    Se puede ejecutar más de una vez sin romper nada.
--
--  Seguridad:
--    * Todas las tablas tienen Row Level Security (RLS) activado.
--    * Sin sesión iniciada NO se puede leer ni escribir nada.
--    * Con sesión iniciada, solo acceden las personas dadas de alta en la
--      tabla "junta" (por email confirmado) y según su rol.
--    * Todos los cambios quedan registrados en la tabla "auditoria".
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. JUNTA (quién puede entrar al panel y con qué rol)
-- ---------------------------------------------------------------------
create table if not exists public.junta (
  id          bigint generated always as identity primary key,
  email       text not null unique check (email = lower(email)),
  nombre      text not null,
  rol         text not null check (rol in ('admin','secretaria','tesoreria','diputado','lectura')),
  activo      boolean not null default true,
  created_at  timestamptz not null default now()
);

comment on table public.junta is 'Miembros de junta con acceso al panel. rol: admin | secretaria | tesoreria | diputado | lectura';

-- Devuelve el rol de la persona que ha iniciado sesión (o NULL si no tiene acceso).
-- Solo cuenta si el email está confirmado en Supabase Auth.
create or replace function public.mi_rol()
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  select j.rol
  from public.junta j
  join auth.users u on lower(u.email) = j.email
  where u.id = auth.uid()
    and u.email_confirmed_at is not null
    and j.activo
    -- Si tiene verificación en dos pasos, exigir que haya introducido el código
    and (
      coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = u.id and f.status = 'verified'
      )
    )
  limit 1
$$;

revoke all on function public.mi_rol() from public, anon;
grant execute on function public.mi_rol() to authenticated;

-- ¿Tiene la persona actual alguno de estos roles? ('admin' siempre cuenta)
create or replace function public.tiene_rol(variadic roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.mi_rol() = 'admin' or public.mi_rol() = any(roles), false)
$$;

revoke all on function public.tiene_rol(text[]) from public, anon;
grant execute on function public.tiene_rol(text[]) to authenticated;

-- ---------------------------------------------------------------------
-- 2. HERMANOS
-- ---------------------------------------------------------------------
create table if not exists public.hermanos (
  id                bigint generated always as identity primary key,
  numero            integer unique,
  nombre            text not null,
  apellidos         text not null,
  dni               text,
  fecha_nacimiento  date,
  fecha_alta        date default current_date,
  telefono          text,
  email             text,
  direccion         text,
  localidad         text default 'Sanlúcar de Barrameda',
  codigo_postal     text,
  activo            boolean not null default true,
  fecha_baja        date,
  motivo_baja       text,
  observaciones     text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists hermanos_apellidos_idx on public.hermanos (apellidos, nombre);

-- ---------------------------------------------------------------------
-- 3. CUOTAS (una fila por hermano y año)
-- ---------------------------------------------------------------------
create table if not exists public.cuotas (
  id          bigint generated always as identity primary key,
  hermano_id  bigint not null references public.hermanos(id) on delete cascade,
  anio        integer not null check (anio between 2000 and 2100),
  importe     numeric(8,2) not null default 0 check (importe >= 0),
  pagado      boolean not null default false,
  fecha_pago  date,
  metodo      text check (metodo in ('efectivo','transferencia','domiciliacion','bizum','otro')),
  notas       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (hermano_id, anio)
);

create index if not exists cuotas_anio_idx on public.cuotas (anio);

-- ---------------------------------------------------------------------
-- 4. COFRADÍA: salidas, puestos y asignaciones
-- ---------------------------------------------------------------------
create table if not exists public.salidas (
  id          bigint generated always as identity primary key,
  anio        integer not null check (anio between 2000 and 2100),
  nombre      text not null,
  fecha       date,
  notas       text,
  created_at  timestamptz not null default now()
);

create table if not exists public.puestos (
  id          bigint generated always as identity primary key,
  salida_id   bigint not null references public.salidas(id) on delete cascade,
  seccion     text not null,           -- p. ej. 'Cruz de Guía', 'Tramo 1', 'Paso de Misterio'
  nombre      text not null,           -- p. ej. 'Cruz de Guía', 'Farol', 'Costalero'
  plazas      integer not null default 1 check (plazas between 1 and 500),
  orden       integer not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists puestos_salida_idx on public.puestos (salida_id, orden);

create table if not exists public.asignaciones (
  id          bigint generated always as identity primary key,
  puesto_id   bigint not null references public.puestos(id) on delete cascade,
  salida_id   bigint not null references public.salidas(id) on delete cascade,
  hermano_id  bigint not null references public.hermanos(id) on delete cascade,
  notas       text,
  created_at  timestamptz not null default now(),
  -- Un hermano solo puede tener un puesto por salida
  unique (salida_id, hermano_id)
);

create index if not exists asignaciones_puesto_idx on public.asignaciones (puesto_id);

-- La salida de una asignación siempre es la de su puesto, y no se pueden
-- superar las plazas del puesto.
create or replace function public.asignacion_antes()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_salida bigint;
  v_plazas integer;
  v_ocupadas integer;
begin
  if not public.tiene_rol('diputado') then
    raise exception 'No tienes permiso para organizar la cofradía';
  end if;

  select salida_id, plazas into v_salida, v_plazas
  from public.puestos where id = new.puesto_id
  for update;

  if v_salida is null then
    raise exception 'El puesto no existe';
  end if;

  new.salida_id := v_salida;

  select count(*) into v_ocupadas
  from public.asignaciones
  where puesto_id = new.puesto_id
    and id is distinct from new.id;

  if v_ocupadas >= v_plazas then
    raise exception 'El puesto ya tiene todas sus plazas cubiertas (%)', v_plazas;
  end if;

  return new;
end;
$$;

drop trigger if exists asignacion_antes on public.asignaciones;
create trigger asignacion_antes
  before insert or update on public.asignaciones
  for each row execute function public.asignacion_antes();

-- ---------------------------------------------------------------------
-- 5. updated_at automático
-- ---------------------------------------------------------------------
create or replace function public.tocar_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists hermanos_updated on public.hermanos;
create trigger hermanos_updated before update on public.hermanos
  for each row execute function public.tocar_updated_at();

drop trigger if exists cuotas_updated on public.cuotas;
create trigger cuotas_updated before update on public.cuotas
  for each row execute function public.tocar_updated_at();

-- ---------------------------------------------------------------------
-- 6. AUDITORÍA (registro de quién cambia qué)
-- ---------------------------------------------------------------------
create table if not exists public.auditoria (
  id              bigint generated always as identity primary key,
  fecha           timestamptz not null default now(),
  usuario_id      uuid,
  usuario_email   text,
  tabla           text not null,
  operacion       text not null,
  registro_id     bigint,
  antes           jsonb,
  despues         jsonb
);

create index if not exists auditoria_fecha_idx on public.auditoria (fecha desc);

create or replace function public.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_email text;
begin
  -- Durante la renumeración de hermanos no se registra fila a fila (ver más abajo)
  if current_setting('hermandad.renumerando', true) = 'on' then
    return coalesce(new, old);
  end if;

  select email into v_email from auth.users where id = auth.uid();

  insert into public.auditoria (usuario_id, usuario_email, tabla, operacion, registro_id, antes, despues)
  values (
    auth.uid(),
    v_email,
    tg_table_name,
    tg_op,
    case when tg_op = 'DELETE' then old.id else new.id end,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );

  return coalesce(new, old);
end;
$$;

revoke all on function public.registrar_auditoria() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['junta','hermanos','cuotas','salidas','puestos','asignaciones'] loop
    execute format('drop trigger if exists auditoria_%1$s on public.%1$I', t);
    execute format(
      'create trigger auditoria_%1$s after insert or update or delete on public.%1$I
         for each row execute function public.registrar_auditoria()', t);
  end loop;
end;
$$;

-- Al borrar un hermano, los de número posterior bajan para ocupar el hueco
create or replace function public.renumerar_hermanos()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_minimo  integer;
  v_movidos integer;
  v_numeros text;
begin
  select min(numero), string_agg(numero::text, ', ' order by numero)
    into v_minimo, v_numeros
    from borrados where numero is not null;
  if v_minimo is null then
    return null;
  end if;

  perform set_config('hermandad.renumerando', 'on', true);

  -- Paso 1: nuevo número en negativo (evita choques con el índice único)
  update public.hermanos h
     set numero = -(h.numero - (select count(*) from borrados b where b.numero < h.numero))
   where h.numero > v_minimo;
  get diagnostics v_movidos = row_count;

  -- Paso 2: volver a positivo
  update public.hermanos set numero = -numero where numero < 0;

  perform set_config('hermandad.renumerando', 'off', true);

  if v_movidos > 0 then
    insert into public.auditoria (usuario_id, usuario_email, tabla, operacion, despues)
    values (
      auth.uid(),
      (select email from auth.users where id = auth.uid()),
      'hermanos',
      'RENUMERAR',
      jsonb_build_object('texto',
        format('Borrado el nº %s: %s hermanos con número posterior suben para ocupar el hueco', v_numeros, v_movidos))
    );
  end if;
  return null;
end;
$$;

revoke all on function public.renumerar_hermanos() from public, anon, authenticated;

drop trigger if exists hermanos_renumerar on public.hermanos;
create trigger hermanos_renumerar after delete on public.hermanos
  referencing old table as borrados
  for each statement execute function public.renumerar_hermanos();

-- ---------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.junta        enable row level security;
alter table public.hermanos     enable row level security;
alter table public.cuotas       enable row level security;
alter table public.salidas      enable row level security;
alter table public.puestos      enable row level security;
alter table public.asignaciones enable row level security;
alter table public.auditoria    enable row level security;

-- Los visitantes anónimos no tienen ningún permiso sobre estas tablas.
revoke all on public.junta, public.hermanos, public.cuotas, public.salidas,
              public.puestos, public.asignaciones, public.auditoria from anon;

grant select, insert, update, delete on public.junta, public.hermanos, public.cuotas,
      public.salidas, public.puestos, public.asignaciones to authenticated;
grant select on public.auditoria to authenticated;
revoke insert, update, delete on public.auditoria from authenticated;

-- Borrar políticas anteriores (para poder re-ejecutar el script)
do $$
declare
  p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('junta','hermanos','cuotas','salidas','puestos','asignaciones','auditoria')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end;
$$;

-- JUNTA: cada uno ve su propia fila; el admin ve y gestiona todas.
create policy junta_select on public.junta for select to authenticated
  using (public.tiene_rol('admin') or email = lower(auth.jwt() ->> 'email'));
create policy junta_admin on public.junta for all to authenticated
  using (public.tiene_rol('admin')) with check (public.tiene_rol('admin'));

-- HERMANOS: cualquier miembro de junta lee; secretaría escribe.
create policy hermanos_select on public.hermanos for select to authenticated
  using (public.mi_rol() is not null);
create policy hermanos_insert on public.hermanos for insert to authenticated
  with check (public.tiene_rol('secretaria'));
create policy hermanos_update on public.hermanos for update to authenticated
  using (public.tiene_rol('secretaria')) with check (public.tiene_rol('secretaria'));
create policy hermanos_delete on public.hermanos for delete to authenticated
  using (public.tiene_rol('secretaria'));

-- CUOTAS: cualquier miembro de junta lee; tesorería escribe.
create policy cuotas_select on public.cuotas for select to authenticated
  using (public.mi_rol() is not null);
create policy cuotas_insert on public.cuotas for insert to authenticated
  with check (public.tiene_rol('tesoreria'));
create policy cuotas_update on public.cuotas for update to authenticated
  using (public.tiene_rol('tesoreria')) with check (public.tiene_rol('tesoreria'));
create policy cuotas_delete on public.cuotas for delete to authenticated
  using (public.tiene_rol('tesoreria'));

-- COFRADÍA: cualquier miembro de junta lee; diputado mayor de gobierno escribe.
create policy salidas_select on public.salidas for select to authenticated
  using (public.mi_rol() is not null);
create policy salidas_write on public.salidas for all to authenticated
  using (public.tiene_rol('diputado')) with check (public.tiene_rol('diputado'));

create policy puestos_select on public.puestos for select to authenticated
  using (public.mi_rol() is not null);
create policy puestos_write on public.puestos for all to authenticated
  using (public.tiene_rol('diputado')) with check (public.tiene_rol('diputado'));

create policy asignaciones_select on public.asignaciones for select to authenticated
  using (public.mi_rol() is not null);
create policy asignaciones_write on public.asignaciones for all to authenticated
  using (public.tiene_rol('diputado')) with check (public.tiene_rol('diputado'));

-- AUDITORÍA: solo el admin la consulta. Nadie la puede modificar.
create policy auditoria_select on public.auditoria for select to authenticated
  using (public.tiene_rol('admin'));

-- =====================================================================
-- 8. PRIMER ADMINISTRADOR
--    Cambia el email y el nombre por los tuyos y ejecuta solo esto:
--
--    insert into public.junta (email, nombre, rol)
--    values ('tu-email@ejemplo.com', 'Tu Nombre', 'admin')
--    on conflict (email) do update set rol = 'admin', activo = true;
-- =====================================================================
