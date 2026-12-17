import { NextRequest, NextResponse } from 'next/server';
import { fetchCustomerPointsByRut } from '@/lib/integrations/controlfarma';
import { getCorsHeaders } from '@/lib/pharmacy-security';

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request, 'GET, OPTIONS'),
  });
}

export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request, 'GET, OPTIONS');
  const rut = request.nextUrl.searchParams.get('rut');

  if (!rut || rut.trim().length < 7) {
    return NextResponse.json(
      { error: 'Debe proporcionar un RUT válido para consultar puntos.' },
      { status: 400, headers: corsHeaders }
    );
  }

  try {
    const result = await fetchCustomerPointsByRut(rut);
    return NextResponse.json(result, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error al consultar puntos en ControlFarma.' },
      { status: 502, headers: corsHeaders }
    );
  }
}
