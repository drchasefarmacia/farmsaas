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
    const formData = await request.formData();
    const buyerRut = String(formData.get('buyer_rut') || '').trim();
    const buyerBirthDateStr = String(formData.get('buyer_birth_date') || '').trim();
    const buyerEmail = String(formData.get('buyer_email') || '').trim();
    const buyerPhone = String(formData.get('buyer_phone') || '').trim();
    const branchCode = String(formData.get('branch_code') || 'SUC-01').trim();
    const productTitle = String(formData.get('product_title') || 'Medicamento con receta').trim();
    const file = formData.get('prescription_file') as File | null;

    if (!buyerRut || !buyerBirthDateStr || !buyerEmail || !buyerPhone || !file) {
      return NextResponse.json(
        { error: 'Faltan campos obligatorios o el archivo de receta médica.' },
        { status: 400, headers: corsHeaders }
      );
    }

    // Validación estricta mayoría de edad (RM 2271)
    const dob = new Date(buyerBirthDateStr);
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
    if (Number.isNaN(age) || age < 18) {
      return NextResponse.json(
        { error: 'La solicitud de medicamentos está restringida a mayores de 18 años.' },
        { status: 400, headers: corsHeaders }
      );
    }

    const supabase = await createClient();

    // Resolver sucursal por código
    const { data: branch } = await supabase
      .from('pharmacy_branches')
      .select('id, code, name')
      .eq('code', branchCode)
      .maybeSingle();

    // Subir receta al bucket privado `prescriptions`
    const ext = (file.name.split('.').pop() || 'pdf').toLowerCase();
    const safePath = `${branchCode}/${Date.now()}-${buyerRut.replace(/[^0-9kK]/g, '')}.${ext}`;
    const arrayBuffer = await file.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from('prescriptions')
      .upload(safePath, arrayBuffer, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: 'Error al almacenar la receta en el repositorio privado.', details: uploadError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    // Crear orden preliminar pendiente de visación QF (sin cobro todavía)
    const orderNumber = `RX-${Date.now()}`;
    const { data: order, error: orderError } = await supabase
      .from('pharmacy_orders')
      .insert({
        order_number: orderNumber,
        branch_id: branch?.id,
        buyer_full_name: buyerEmail,
        buyer_rut: buyerRut,
        buyer_birth_date: buyerBirthDateStr,
        is_adult_verified: true,
        buyer_email: buyerEmail,
        buyer_phone: buyerPhone,
        delivery_type: 'pickup',
        requires_prescription: true,
        total_clp: 0,
        status: 'pending_qf_review',
      })
      .select('id')
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { error: 'No fue posible crear la solicitud de expendio.', details: orderError?.message },
        { status: 500, headers: corsHeaders }
      );
    }

    const { data: review, error: reviewError } = await supabase
      .from('prescriptions_qf_review')
      .insert({
        order_id: order.id,
        branch_id: branch?.id,
        buyer_rut: buyerRut,
        prescription_format: ext === 'pdf' ? 'electronica' : 'digitalizada',
        encrypted_file_path: safePath,
        qf_status: 'PENDIENTE',
        qf_notes: `Solicitud desde Shopify: ${productTitle}`,
      })
      .select('id')
      .single();

    if (reviewError) {
      return NextResponse.json(
        { error: 'No fue posible registrar la visación QF.', details: reviewError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    return NextResponse.json(
      { ok: true, reviewId: review.id, orderNumber },
      { status: 201, headers: corsHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error inesperado al procesar la receta.' },
      { status: 500, headers: corsHeaders }
    );
  }
}
