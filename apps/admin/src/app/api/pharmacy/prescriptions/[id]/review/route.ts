import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createApprovedPrescriptionDraftOrder } from '@/lib/integrations/shopify';

/**
 * GET: Genera URL firmada temporal (5 min) para visualizar la receta cifrada.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { data: review, error } = await supabase
    .from('prescriptions_qf_review')
    .select('id, encrypted_file_path')
    .eq('id', id)
    .single();

  if (error || !review?.encrypted_file_path) {
    return NextResponse.json(
      { error: 'No se encontró archivo de receta para esta solicitud.' },
      { status: 404 }
    );
  }

  const { data: signed, error: signError } = await supabase.storage
    .from('prescriptions')
    .createSignedUrl(review.encrypted_file_path, 300);

  if (signError || !signed?.signedUrl) {
    return NextResponse.json(
      { error: 'No fue posible generar URL segura de la receta.', details: signError?.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ signedUrl: signed.signedUrl, expiresInSeconds: 300 });
}

/**
 * PATCH: Visación del Químico Farmacéutico (APROBADA | RECHAZADA | APROBADA_CRITERIO_QF).
 * Si se aprueba, genera el Shopify Draft Order (link de pago) para retiro en sucursal autorizada.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const body = await request.json();
  const qfStatus = String(body?.qf_status || '');
  const qfNotes = String(body?.qf_notes || '').trim();
  const priceClp = Number(body?.price_clp || 0);

  if (!['APROBADA', 'RECHAZADA', 'APROBADA_CRITERIO_QF'].includes(qfStatus)) {
    return NextResponse.json({ error: 'Estado de visación QF inválido.' }, { status: 400 });
  }

  if (qfStatus === 'RECHAZADA' && !qfNotes) {
    return NextResponse.json(
      { error: 'Debes indicar el motivo de rechazo para el paciente.' },
      { status: 400 }
    );
  }

  if (qfStatus === 'APROBADA_CRITERIO_QF' && !qfNotes) {
    return NextResponse.json(
      { error: 'Debes documentar la justificación clínica de tratamiento crónico (Criterio Q.F.).' },
      { status: 400 }
    );
  }

  const { data: review, error: fetchError } = await supabase
    .from('prescriptions_qf_review')
    .select('*, pharmacy_orders(*), pharmacy_branches(code, name)')
    .eq('id', id)
    .single();

  if (fetchError || !review) {
    return NextResponse.json({ error: 'Solicitud de receta no encontrada.' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  const { error: updateReviewErr } = await supabase
    .from('prescriptions_qf_review')
    .update({
      qf_status: qfStatus,
      qf_notes: qfNotes || review.qf_notes,
      final_branch_qf_user_id: user.id,
      reviewed_at: nowIso,
    })
    .eq('id', id);

  if (updateReviewErr) {
    return NextResponse.json(
      { error: 'Error al guardar la visación QF.', details: updateReviewErr.message },
      { status: 500 }
    );
  }

  let draftOrder = null;
  const order = review.pharmacy_orders as any;
  const branch = review.pharmacy_branches as any;

  if (qfStatus === 'APROBADA' || qfStatus === 'APROBADA_CRITERIO_QF') {
    draftOrder = await createApprovedPrescriptionDraftOrder({
      customerEmail: order?.buyer_email || 'paciente@farmacia.cl',
      customerRut: review.buyer_rut,
      branchCode: branch?.code || 'SUC-01',
      branchName: branch?.name || 'Sucursal Autorizada',
      prescriptionReviewId: review.id,
      lineItems: [
        {
          title: review.qf_notes || 'Medicamento con Receta Visada por QF',
          quantity: 1,
          priceClp: priceClp > 0 ? priceClp : Number(order?.total_clp || 1000),
        },
      ],
    });

    if (order?.id) {
      await supabase
        .from('pharmacy_orders')
        .update({ status: 'approved_qf', updated_at: nowIso })
        .eq('id', order.id);
    }
  } else if (qfStatus === 'RECHAZADA' && order?.id) {
    await supabase
      .from('pharmacy_orders')
      .update({ status: 'rejected_qf', updated_at: nowIso })
      .eq('id', order.id);
  }

  return NextResponse.json({
    ok: true,
    qf_status: qfStatus,
    draftOrder,
  });
}
