import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

export async function POST(request: NextRequest) {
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

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('pharmacy_complaints')
      .insert({
        complaint_code,
        branch_id: branch_id || null,
        complainant_full_name,
        complainant_rut,
        complainant_email,
        complainant_phone,
        category,
        description,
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
