import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

/**
 * Vista pública anonimizada del Libro de Reclamos (RM 2271, pág. 7 y 12).
 * Permite búsqueda por texto y filtro por categoría sin exponer PII del reclamante.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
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
    query = query.or(`description.ilike.%${q}%,complaint_code.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: 'No fue posible consultar los reclamos públicos.', details: error.message },
      { status: 500, headers: corsHeaders }
    );
  }

  return NextResponse.json({ complaints: data || [] }, { headers: corsHeaders });
}
