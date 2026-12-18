import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdmin: SupabaseClient | null = null;

/**
 * Cliente Supabase con Service Role Key para rutas API de servidor que reciben
 * solicitudes públicas controladas (recetas, libro de reclamos) con RLS estricto.
 * NUNCA importar este archivo en componentes cliente ('use client').
 */
export function createAdminClient(): SupabaseClient {
  if (cachedAdmin) return cachedAdmin;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_KEY;

  if (!url || !serviceKey) {
    const missing = [!url ? 'NEXT_PUBLIC_SUPABASE_URL' : null, !serviceKey ? 'SUPABASE_SERVICE_ROLE_KEY' : null]
      .filter(Boolean)
      .join(', ');
    throw new Error(`Falta(n) variable(s) de entorno en el servidor: ${missing}.`);
  }

  cachedAdmin = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return cachedAdmin;
}
