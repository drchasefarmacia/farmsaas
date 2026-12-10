import { NextRequest, NextResponse } from 'next/server';
import { fetchCustomerPointsByRut } from '@/lib/integrations/controlfarma';

export async function GET(request: NextRequest) {
  const rut = request.nextUrl.searchParams.get('rut');
  if (!rut || rut.trim().length < 7) {
    return NextResponse.json(
      { error: 'Debe proporcionar un RUT válido para consultar puntos.' },
      { status: 400 }
    );
  }

  try {
    const result = await fetchCustomerPointsByRut(rut);
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error al consultar puntos en ControlFarma.' },
      { status: 502 }
    );
  }
}
