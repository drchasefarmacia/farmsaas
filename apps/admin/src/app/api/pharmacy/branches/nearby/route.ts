import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCorsHeaders } from '@/lib/pharmacy-security';
import { rankBranchesByDistance } from '@/lib/integrations/google-maps';
import { fetchBranchStockFromControlFarma } from '@/lib/integrations/controlfarma';

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request, 'GET, OPTIONS'),
  });
}

/**
 * Ordena las sucursales activas de Farmacias Dr. Chase por cercanía
 * (Google Maps Distance Matrix si hay API key, o fallback Haversine).
 * Opcionalmente acepta `sku` para adjuntar estado de stock desde ControlFarma.
 */
export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request, 'GET, OPTIONS');
  const latParam = request.nextUrl.searchParams.get('lat');
  const lngParam = request.nextUrl.searchParams.get('lng');
  const sku = (request.nextUrl.searchParams.get('sku') || '').trim();

  try {
    const supabase = createAdminClient();
    const { data: branches, error } = await supabase
      .from('pharmacy_branches')
      .select('code, name, address, commune, region, phone, lat, lng, has_cenabast_agreement')
      .eq('is_active', true)
      .order('code', { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: 'No fue posible consultar las sucursales.', details: error.message },
        { status: 500, headers: corsHeaders }
      );
    }

    const withCoords = (branches || []).filter(
      (b: any) => typeof b.lat === 'number' && typeof b.lng === 'number'
    );

    const lat = latParam != null ? Number(latParam) : NaN;
    const lng = lngParam != null ? Number(lngParam) : NaN;

    let ranked: any[];
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && withCoords.length > 0) {
      ranked = await rankBranchesByDistance(
        { lat, lng },
        withCoords.map((b: any) => ({
          code: b.code,
          name: b.name,
          address: b.address,
          commune: b.commune,
          lat: Number(b.lat),
          lng: Number(b.lng),
        }))
      );
      // Re-adjuntar región/teléfono
      const byCode = new Map((branches || []).map((b: any) => [b.code, b]));
      ranked = ranked.map((r) => ({
        ...r,
        region: byCode.get(r.code)?.region || '',
        phone: byCode.get(r.code)?.phone || '',
        hasCenabast: Boolean(byCode.get(r.code)?.has_cenabast_agreement),
      }));
    } else {
      ranked = (branches || []).map((b: any) => ({
        code: b.code,
        name: b.name,
        address: b.address,
        commune: b.commune,
        region: b.region || '',
        phone: b.phone || '',
        hasCenabast: Boolean(b.has_cenabast_agreement),
        distanceKm: null,
        durationText: null,
        source: 'default_order',
      }));
    }

    if (sku) {
      try {
        const stockRes = await fetchBranchStockFromControlFarma(sku);
        const stockMap = new Map(stockRes.items.map((i) => [i.branchCode, i]));
        ranked = ranked.map((b) => {
          const item = stockMap.get(b.code);
          return {
            ...b,
            stockSource: stockRes.source,
            stockStatus:
              stockRes.source === 'mock_sandbox'
                ? 'por_confirmar'
                : item && item.stock > 0
                ? 'disponible'
                : 'sin_stock',
          };
        });
      } catch {
        ranked = ranked.map((b) => ({ ...b, stockStatus: 'por_confirmar' }));
      }
    }

    return NextResponse.json({ branches: ranked }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error al ordenar sucursales.' },
      { status: 500, headers: corsHeaders }
    );
  }
}
