import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Estas dos variables se configuran en Vercel (Settings → Environment Variables)
// y en local en un archivo .env (ver .env.example).
// La "anon key" es pública por diseño: la seguridad real la ponen las
// políticas RLS de la base de datos (supabase/schema.sql).
const url = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigurado = Boolean(url && anonKey);

export const supabase: SupabaseClient = supabaseConfigurado
  ? createClient(url!, anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true, // para los enlaces de invitación y de recuperar contraseña
      },
    })
  : (null as unknown as SupabaseClient);
