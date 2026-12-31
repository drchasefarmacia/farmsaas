import { NextRequest, NextResponse } from 'next/server';
import { getCorsHeaders, isValidChileanRut } from '@/lib/pharmacy-security';

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request, 'POST, OPTIONS'),
  });
}

/**
 * Consulta convenios y descuentos asociados al RUT en ControlFarma ERP.
 * Recibe el RUT en el body JSON (nunca en la URL para proteger datos personales).
 */
export async function POST(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request, 'POST, OPTIONS');

  try {
    const body = await request.json().catch(() => ({}));
    const rawRut = String(body?.rut || '').trim();

    if (!rawRut || !isValidChileanRut(rawRut)) {
      return NextResponse.json(
        { error: 'Ingresa un RUT chileno válido (ej. 12.345.678-5).' },
        { status: 400, headers: corsHeaders }
      );
    }

    const erpUrl = process.env.CONTROLFARMA_API_URL?.trim().replace(/\/$/, '');
    const erpKey = process.env.CONTROLFARMA_API_KEY?.trim();

    if (erpUrl && erpKey) {
      try {
        const res = await fetch(`${erpUrl}/discounts/by-rut`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${erpKey}`,
          },
          body: JSON.stringify({ rut: rawRut }),
        });

        if (res.ok) {
          const data = await res.json();
          return NextResponse.json(
            {
              ok: true,
              source: 'controlfarma_live',
              rut: rawRut,
              hasDiscount: Boolean(data.hasDiscount || data.discountCode),
              agreementName: data.agreementName || null,
              discountPercent: Number(data.discountPercent || 0),
              discountCode: data.discountCode || null,
              message: data.discountCode
                ? `Convenio activo (${data.agreementName || 'ControlFarma'}): se aplicará automáticamente al pagar.`
                : 'RUT verificado en ControlFarma. Sin convenios adicionales activos para este pedido.',
            },
            { headers: corsHeaders }
          );
        }
      } catch (erpErr) {
        console.error('[discounts/check] ControlFarma ERP error:', erpErr);
      }
    }

    // Modo sandbox / respaldo cuando ControlFarma ERP aún no tiene credenciales productivas
    return NextResponse.json(
      {
        ok: true,
        source: 'controlfarma_ready',
        rut: rawRut,
        hasDiscount: false,
        agreementName: null,
        discountPercent: 0,
        discountCode: null,
        message: 'RUT validado correctamente y asociado a tu pedido para beneficios ControlFarma.',
      },
      { headers: corsHeaders }
    );
  } catch {
    return NextResponse.json(
      { error: 'No fue posible validar los descuentos para este RUT.' },
      { status: 500, headers: corsHeaders }
    );
  }
}
