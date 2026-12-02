-- =====================================================================
--  VERIFICACIÓN EN DOS PASOS (MFA) · obligatoria a nivel de base de datos
--
--  Ejecutar UNA vez en Supabase → SQL Editor (se puede repetir sin problema).
--
--  Si un usuario ha activado la verificación en dos pasos, solo tendrá acceso
--  a los datos cuando haya introducido el código (nivel "aal2"). Así, aunque
--  alguien consiga su contraseña, no podrá leer nada sin el móvil.
--  Los usuarios que no la han activado siguen entrando solo con contraseña.
-- =====================================================================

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
