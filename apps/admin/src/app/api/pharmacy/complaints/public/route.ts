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
 * Vista pública anonimizada del Libro de Reclamos (RM 2271, pág. 7 y 12).
 * Permite búsqueda por texto y filtro por categoría sin exponer PII del reclamante.
 */
export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request, 'GET, OPTIONS');

  try {
    const supabase = createAdminClient();
    const q = request.nextUrl.searchParams.get('q')?.trim() || '';
    const category = request.nextUrl.searchParams.get('category')?.trim() || '';

    let query = supabase
      .from('public_pharmacy_complaints')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (category) {
      query = query.eq('category', category);
    }
    if (q) {
      const safeQ = q.replace(/[%_,()]/g, ' ').trim();
      if (safeQ) {
        query = query.or(`description.ilike.%${safeQ}%,complaint_code.ilike.%${safeQ}%`);
      }
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json(
        { error: 'No fue posible consultar los reclamos públicos.', details: error.message },
        { status: 500, headers: corsHeaders }
      );
    }

    return NextResponse.json({ complaints: data || [] }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error al consultar el libro de reclamos.' },
      { status: 500, headers: corsHeaders }
    );
  }
}
