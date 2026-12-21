import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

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

/**
 * Valida formato y dígito verificador (módulo 11) de un RUT chileno.
 */
export function isValidChileanRut(rawRut: string): boolean {
  const clean = rawRut.replace(/[.\-\s]/g, '').toUpperCase();
  if (!/^\d{7,8}[0-9K]$/.test(clean)) return false;
  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);
  let sum = 0;
  let multiplier = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const rem = 11 - (sum % 11);
  const expected = rem === 11 ? '0' : rem === 10 ? 'K' : String(rem);
  return dv === expected;
}

/**
 * Verifica los magic bytes reales de archivos subidos (PDF, JPG, PNG, WEBP)
 * para evitar archivos renombrados con extensión falsa.
 */
export function hasValidFileMagicBytes(buffer: ArrayBuffer, ext: string): boolean {
  const b = new Uint8Array(buffer);
  if (b.length < 4) return false;
  if (ext === 'pdf') {
    return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
  }
  if (ext === 'jpg' || ext === 'jpeg') {
    return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  }
  if (ext === 'png') {
    return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  }
  if (ext === 'webp') {
    return (
      b.length >= 12 &&
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 // WEBP
    );
  }
  return false;
}
