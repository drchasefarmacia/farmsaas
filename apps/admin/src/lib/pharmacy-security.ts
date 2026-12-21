import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { hasValidFileMagicBytes, isValidChileanRut } from '@farmacia-isp/rules';

export { hasValidFileMagicBytes, isValidChileanRut };

const DEFAULT_ALLOWED_ORIGINS = [
  'https://chase-farmaceutica-spa-0ra5y1mc.myshopify.com',
  'https://drchase.cl',
  'https://www.drchase.cl',
  'https://farmaciasdrchase.cl',
  'https://www.farmaciasdrchase.cl',
];

export function getCorsHeaders(
  request: NextRequest,
  methods: string
): Record<string, string> {
  const origin = request.headers.get('origin') || '';
  const envOrigins = (process.env.ALLOWED_SHOP_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);

  const allowed = envOrigins.length > 0 ? envOrigins : DEFAULT_ALLOWED_ORIGINS;
  const isLocal =
    origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:');
  const isAllowed = origin && (allowed.includes(origin) || isLocal);

  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : allowed[0],
    'Access-Control-Allow-Methods': methods,
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

export type StaffRole = 'agency_admin' | 'client_operator' | 'client_viewer';

export interface StaffAuthResult {
  ok: boolean;
  userId?: string;
  email?: string;
  role?: StaffRole;
  status?: 401 | 403;
  error?: string;
}

/**
 * Verifica que la petición tenga sesión autenticada en Supabase y un rol permitido
 * en `user_profiles` (por defecto `agency_admin` o `client_operator` para QF/DT).
 */
export async function requireStaffRole(
  allowedRoles: StaffRole[] = ['agency_admin', 'client_operator']
): Promise<StaffAuthResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, status: 401, error: 'No autorizado. Inicia sesión.' };
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const role = profile?.role as StaffRole | undefined;
  if (!role || !allowedRoles.includes(role)) {
    return {
      ok: false,
      status: 403,
      error: 'Permisos insuficientes para realizar esta acción sanitaria.',
    };
  }

  return { ok: true, userId: user.id, email: user.email || '', role };
}

/**
 * Envía correo transaccional mediante Resend (si RESEND_API_KEY está configurada).
 * No lanza excepción si falla el envío para no revertir la visación QF ya guardada;
 * devuelve el estado para trazabilidad.
 */
export async function sendPharmacyEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { sent: false, reason: 'RESEND_API_KEY no configurada' };
  }

  const from =
    process.env.RESEND_FROM_EMAIL ||
    'Farmacias Dr. Chase <notificaciones@farmaciasdrchase.cl>';

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      return { sent: false, reason: `Resend ${res.status}: ${text}` };
    }
    return { sent: true };
  } catch (err: any) {
    return { sent: false, reason: err?.message || 'Error de red en Resend' };
  }
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
