import { NextRequest, NextResponse } from 'next/server';
import { fetchCustomerPointsByRut } from '@/lib/integrations/controlfarma';
import { getCorsHeaders, isValidChileanRut } from '@/lib/pharmacy-security';

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request, 'POST, GET, OPTIONS'),
  });
}

async function handlePointsLookup(request: NextRequest, rawRut: string) {
  const corsHeaders = getCorsHeaders(request, 'POST, GET, OPTIONS');
  const rut = rawRut.trim();

  if (!rut || !isValidChileanRut(rut)) {
    return NextResponse.json(
      { error: 'Ingresa un RUT chileno válido (ej. 12.345.678-5).' },
      { status: 400, headers: corsHeaders }
    );
  }

  try {
    const result = await fetchCustomerPointsByRut(rut);
    return NextResponse.json(result, { headers: corsHeaders });
  } catch (err) {
    console.error('[pharmacy/points] Error:', err);
    return NextResponse.json(
      { error: 'No fue posible consultar puntos en este momento.' },
      { status: 502, headers: corsHeaders }
    );
  }
}

/**
 * POST (recomendado, Ley 21.719): recibe el RUT en el body JSON para evitar exposición en URL/logs.
 */
export async function POST(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request, 'POST, GET, OPTIONS');
  try {
    const body = await request.json();
    return handlePointsLookup(request, String(body?.rut || ''));
  } catch {
    return NextResponse.json(
      { error: 'Solicitud JSON inválida.' },
      { status: 400, headers: corsHeaders }
    );
  }
}

/**
 * GET (compatibilidad temporal): prefiere POST para no exponer el RUT en querystring.
 */
export async function GET(request: NextRequest) {
  return handlePointsLookup(request, request.nextUrl.searchParams.get('rut') || '');
}
