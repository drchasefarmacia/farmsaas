import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCorsHeaders } from '@/lib/pharmacy-security';

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request, 'GET, OPTIONS'),
  });
}

/**
 * Sección I.3.1 RM 2271: Buscador exacto de medicamentos.
 * - Exige coincidencia de todos los tokens (nombre, DCI o dosis).
 * - Si el usuario busca monodroga (sin "+" ni "/"), excluye asociaciones.
 * - Prioriza bioequivalentes como primera opción (Sección II.1 pág. 11).
 */
export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request, 'GET, OPTIONS');
  const rawQuery = (request.nextUrl.searchParams.get('q') || '').trim();

  if (rawQuery.length < 2) {
    return NextResponse.json({ results: [], query: rawQuery }, { headers: corsHeaders });
  }

  try {
    const supabase = createAdminClient();
    const { data: products, error } = await supabase
      .from('pharmacy_products')
      .select(
        'id, sku, name, active_ingredient_dci, pharmaceutical_form, dosage, pack_quantity, fraction_unit_type, sale_condition, storage_condition, is_bioequivalent, is_cenabast, is_petitorio_minimo, secondary_pack_image_url, branch_inventory(price_clp, fractional_price_clp, stock_quantity, availability_status)'
      )
      .eq('is_active', true)
      .limit(500);

    if (error) {
      return NextResponse.json(
        { error: 'Error al consultar el catálogo farmacéutico.', details: error.message },
        { status: 500, headers: corsHeaders }
      );
    }

    const query = rawQuery.toLowerCase();
    const tokens = query.split(/\s+/).filter(Boolean);
    const queryLooksLikeAssociation = query.includes('+') || query.includes('/');

    const filtered = (products || [])
      .filter((p: any) => {
        const dci = String(p.active_ingredient_dci || '').toLowerCase();
        const name = String(p.name || '').toLowerCase();
        const dosage = String(p.dosage || '').toLowerCase();
        const searchable = `${name} ${dci} ${dosage}`;

        const allTokensMatch = tokens.every((token) => {
          const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(`(^|\\b|\\s)${escaped}`, 'i');
          return regex.test(searchable);
        });
        if (!allTokensMatch) return false;

        const productIsAssociation = dci.includes('+') || dci.includes('/');
        if (!queryLooksLikeAssociation && productIsAssociation && dci !== query) {
          return false;
        }
        return true;
      })
      .sort((a: any, b: any) => Number(Boolean(b.is_bioequivalent)) - Number(Boolean(a.is_bioequivalent)))
      .slice(0, 24)
      .map((p: any) => {
        const inv = Array.isArray(p.branch_inventory) ? p.branch_inventory : [];
        const availableInv = inv.filter((i: any) => i.availability_status === 'AVAILABLE' && i.stock_quantity > 0);
        const minPrice = availableInv.length > 0
          ? Math.min(...availableInv.map((i: any) => Number(i.price_clp || 0)))
          : inv[0]?.price_clp ?? null;
        const minFrac = availableInv.length > 0
          ? Math.min(...availableInv.map((i: any) => Number(i.fractional_price_clp || 0)))
          : inv[0]?.fractional_price_clp ?? null;

        return {
          id: p.id,
          sku: p.sku,
          name: p.name,
          dci: p.active_ingredient_dci,
          form: p.pharmaceutical_form,
          dosage: p.dosage,
          fractionUnitType: p.fraction_unit_type,
          saleCondition: p.sale_condition,
          isBioequivalent: Boolean(p.is_bioequivalent),
          isCenabast: Boolean(p.is_cenabast),
          imageUrl: p.secondary_pack_image_url,
          priceClp: minPrice,
          fractionalPriceClp: minFrac,
          availableBranchesCount: availableInv.length,
        };
      });

    return NextResponse.json({ results: filtered, query: rawQuery }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error en búsqueda exacta ISP.' },
      { status: 500, headers: corsHeaders }
    );
  }
}
