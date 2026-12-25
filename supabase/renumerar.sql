-- =====================================================================
--  RENUMERAR HERMANOS AL BORRAR
--  Cuando se borra un hermano, los que tienen un número mayor bajan
--  para ocupar el hueco (si se borra el 30, el 31 pasa a ser el 30, etc.).
--
--  Cómo usarlo: Supabase → SQL Editor → New query → pega este archivo → Run.
--  Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- La auditoría no registra fila a fila los cambios de número de la
-- renumeración (serían cientos); se guarda un único resumen.
create or replace function public.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_email text;
begin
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
