import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCorsHeaders } from '@/lib/pharmacy-security';

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request, 'POST, OPTIONS'),
  });
}

export async function POST(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request, 'POST, OPTIONS');

  try {
    const body = await request.json();
    const {
      complainant_full_name,
      complainant_rut,
      complainant_email,
      complainant_phone,
      category,
      description,
      branch_id,
    } = body || {};

    if (
      !complainant_full_name ||
      !complainant_rut ||
      !complainant_email ||
      !complainant_phone ||
      !category ||
      !description
    ) {
      return NextResponse.json(
        { error: 'Todos los campos obligatorios del Libro de Reclamos deben completarse.' },
        { status: 400, headers: corsHeaders }
      );
    }

    const now = new Date();
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randPart = Math.floor(1000 + Math.random() * 9000);
    const complaint_code = `REC-${datePart}-${randPart}`;

    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('pharmacy_complaints')
      .insert({
        complaint_code,
        branch_id: branch_id || null,
        complainant_full_name: String(complainant_full_name).trim(),
        complainant_rut: String(complainant_rut).trim(),
        complainant_email: String(complainant_email).trim(),
        complainant_phone: String(complainant_phone).trim(),
        category: String(category).trim(),
        description: String(description).trim(),
        status: 'ingresado',
      })
      .select('id, complaint_code, status, created_at')
      .single();

    if (error) {
      return NextResponse.json(
        { error: 'No fue posible registrar el reclamo.', details: error.message },
        { status: 500, headers: corsHeaders }
      );
    }

    return NextResponse.json(data, { status: 201, headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error al procesar el reclamo.' },
      { status: 500, headers: corsHeaders }
    );
  }
}
