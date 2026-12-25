# Panel de administración · Puesta en marcha

El panel está en **`/admin`** (por ejemplo `https://www.hermandaddesantaangela.com/admin`).
Usa **Supabase** para el login y la base de datos. La web sigue siendo estática en Vercel.

## 1. Crear el proyecto en Supabase (gratis)

1. Entra en <https://supabase.com> → **New project**.
   - Nombre: `hermandad-santa-angela`
   - Región: **West EU (Ireland)** o **Central EU (Frankfurt)**. Los datos se quedan en la UE (RGPD).
   - Guarda la contraseña de la base de datos en un sitio seguro.
2. Ve a **SQL Editor → New query**, pega el contenido de [`schema.sql`](./schema.sql) y pulsa **Run**.

## 2. Configurar el login

En **Authentication**:

1. **Sign In / Providers → Email**:
   - ✅ *Enable Email provider*
   - ❌ **Desactiva "Allow new users to sign up"**. Así nadie puede registrarse por su cuenta; solo entran los que invites.
   - ✅ *Confirm email*
2. **URL Configuration**:
   - *Site URL*: `https://www.hermandaddesantaangela.com/admin/cuenta`
   - *Redirect URLs*: añade `https://www.hermandaddesantaangela.com/admin/cuenta` y, para probar las vistas previas de Vercel, `https://*.vercel.app/admin/cuenta`.
3. (Opcional) **Emails → Templates**: traduce al español los correos de *Invite user* y *Reset password*.

## 3. Darte de alta como administrador

1. **Authentication → Users → Invite user** → tu email. Abre el correo, pulsa el enlace y crea tu contraseña.
2. En **SQL Editor**, ejecuta esto con tus datos:

   ```sql
   insert into public.junta (email, nombre, rol)
   values ('tu-email@ejemplo.com', 'Tu Nombre', 'admin')
   on conflict (email) do update set rol = 'admin', activo = true;
   ```

A partir de aquí, al resto de la junta le das acceso desde el propio panel (**Junta y registro → + Dar acceso**). Después le invitas desde *Authentication → Users → Invite user*.

## 4. Conectar la web (Vercel)

En Supabase: **Project Settings → API** (o *Data API*). Copia:

- **Project URL**
- **anon / public key** (también puede llamarse *publishable key*)

En Vercel: **tu proyecto → Settings → Environment Variables**. Añade, para *Production* y *Preview*:

| Nombre                     | Valor            |
| -------------------------- | ---------------- |
| `PUBLIC_SUPABASE_URL`      | la Project URL   |
| `PUBLIC_SUPABASE_ANON_KEY` | la anon key      |

Después, **Deployments → Redeploy**.

> La *anon key* es pública por diseño: va dentro de la web. La seguridad la ponen las reglas RLS de la base de datos.
> **Nunca** pongas la `service_role key` en Vercel ni en el código.

Para probar en local: copia `.env.example` como `.env`, rellénalo y ejecuta `npm run dev`.

## 5. Verificación en dos pasos (recomendado)

1. En **SQL Editor**, ejecuta una vez el archivo [`mfa.sql`](./mfa.sql). Con eso, la base de datos exige el código a quien tenga la verificación activada.
2. En **Authentication → Multi-Factor**, comprueba que **TOTP (App Authenticator)** está activado. Viene activado por defecto.
3. Cada miembro de la junta la activa desde el panel, en **Mi cuenta → Verificación en dos pasos**: escanea el código QR con Google Authenticator o Microsoft Authenticator y escribe el código de 6 cifras.

Si alguien pierde el móvil, el administrador puede quitarle la verificación en **Authentication → Users →** (el usuario) **→ Factors → Delete**.

## Roles

| Rol                         | Hermanos | Cuotas | Cofradía | Accesos y registro |
| --------------------------- | :------: | :----: | :------: | :----------------: |
| Administrador               | ✏️ | ✏️ | ✏️ | ✏️ |
| Secretaría                  | ✏️ | 👁 | 👁 | — |
| Tesorería                   | 👁 | ✏️ | 👁 | — |
| Diputado Mayor de Gobierno  | 👁 | 👁 | ✏️ | — |
| Solo lectura                | 👁 | 👁 | 👁 | — |

✏️ = consultar y modificar · 👁 = solo consultar

## Seguridad: qué protege a los datos

- **Row Level Security** en todas las tablas: sin sesión no se lee nada. Con sesión, solo acceden los emails dados de alta y activos en la tabla `junta`, y cada uno según su rol. Esto lo controla la base de datos, no la web.
- Registro público desactivado (paso 2) y email confirmado obligatorio.
- **Registro de cambios** (`auditoria`): quién creó, modificó o borró cada dato y cuándo. Nadie puede modificarlo desde el panel.
- Cabeceras de seguridad en `/admin` (`vercel.json`): no se puede incrustar en otras webs, no se cachea y no se indexa en Google.

### Recomendaciones (RGPD)

- Recoge en la ficha de inscripción el consentimiento para el tratamiento de datos.
- Da acceso solo a quien lo necesite y desactívalo cuando cambie la junta.
- Usa contraseñas largas. Si queréis más seguridad, Supabase permite activar la verificación en dos pasos (MFA).
- Supabase hace copias de seguridad diarias en el plan Pro. En el plan gratuito, exportad de vez en cuando los listados a Excel desde el panel.
- En el plan gratuito, Supabase **pausa el proyecto tras 7 días sin uso**. Se reactiva desde el panel de Supabase con un clic.

## 6. Renumerar hermanos al borrar

Si ya tenías el panel funcionando antes de este cambio, ejecuta una vez
`supabase/renumerar.sql` en **SQL Editor → New query → Run**.

A partir de ahí, al borrar un hermano, los que tienen un número posterior
bajan para ocupar el hueco (si se borra el 30, el 31 pasa a ser el 30, etc.).
Dar de **baja** a un hermano (desmarcar «Hermano activo») no cambia ningún número.

