import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  escapeHtml,
  requireStaffRole,
  sendPharmacyEmail,
} from '@/lib/pharmacy-security';
import { createApprovedPrescriptionDraftOrder } from '@/lib/integrations/shopify';
import { getSignedPrivateUrl, parseStoredPaths } from '@/lib/storage';

/**
 * GET: Genera URL firmada temporal (5 min) para visualizar la receta cifrada.
 * Restringido a personal QF/DT/admin autenticado.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(['agency_admin', 'client_operator']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const supabase = createAdminClient();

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

  try {
    const paths = parseStoredPaths(review.encrypted_file_path);
    const files = await Promise.all(
      paths.map(async (storedPath, idx) => ({
        url: await getSignedPrivateUrl('prescriptions', storedPath, 300),
        isPdf: /\.pdf(\?|$)/i.test(storedPath),
        label: paths.length > 1 ? `Receta ${idx + 1}` : 'Receta médica',
      }))
    );
    return NextResponse.json({
      signedUrl: files[0]?.url || '',
      files,
      expiresInSeconds: 300,
    });
  } catch (signErr: any) {
    return NextResponse.json(
      { error: 'No fue posible generar URL segura de la receta.', details: signErr?.message },
      { status: 500 }
    );
  }
}

/**
 * PATCH: Visación del Químico Farmacéutico (APROBADA | RECHAZADA | APROBADA_CRITERIO_QF).
 * Si se aprueba, genera el Shopify Draft Order, persiste el enlace y notifica al paciente por correo.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
  const auth = await requireStaffRole(['agency_admin', 'client_operator']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const supabase = createAdminClient();

  const body = await request.json();
  const qfStatus = String(body?.qf_status || '');
  const qfNotes = String(body?.qf_notes || '').trim();
  const priceClp = Number(body?.price_clp || 0);
  const createDraftOrder = Boolean(body?.create_draft_order);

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
    .select('*, pharmacy_orders(*), pharmacy_branches(code, name, address, commune)')
    .eq('id', id)
    .single();

  if (fetchError || !review) {
    return NextResponse.json({ error: 'Solicitud de receta no encontrada.' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  let draftOrder = null;
  let emailResult: { sent: boolean; reason?: string } = { sent: false };
  const order = review.pharmacy_orders as any;
  const branch = review.pharmacy_branches as any;
  const customerEmail = order?.buyer_email;
  const customerName = order?.buyer_full_name || 'Paciente';
  const branchLabel = branch
    ? `${branch.name} (${branch.address}, ${branch.commune})`
    : 'Sucursal autorizada';
  const finalPrice = priceClp > 0 ? priceClp : Number(order?.total_clp || 1000);

  // Crear Draft Order en Shopify solo cuando el QF lo solicita explícitamente (pedidos sin pago previo)
  if (createDraftOrder && (qfStatus === 'APROBADA' || qfStatus === 'APROBADA_CRITERIO_QF')) {
    draftOrder = await createApprovedPrescriptionDraftOrder({
      customerEmail: customerEmail || 'paciente@drchase.cl',
      customerRut: review.buyer_rut,
      branchCode: branch?.code || 'SUC-01',
      branchName: branch?.name || 'Sucursal Autorizada',
      prescriptionReviewId: review.id,
      lineItems: [
        {
          title: review.qf_notes || 'Medicamento con Receta Visada por QF',
          quantity: 1,
          priceClp: finalPrice,
        },
      ],
    });
  }

  const baseNotes = String(review.qf_notes || '').trim();
  const combinedNotes = qfNotes
    ? baseNotes && !baseNotes.includes('Obs. QF:')
      ? `${baseNotes} — Obs. QF: ${qfNotes}`
      : qfNotes
    : baseNotes;

  const { error: updateReviewErr } = await supabase
    .from('prescriptions_qf_review')
    .update({
      qf_status: qfStatus,
      qf_notes: combinedNotes,
      final_branch_qf_user_id: auth.userId,
      reviewed_at: nowIso,
    })
    .eq('id', id);

  if (updateReviewErr) {
    return NextResponse.json(
      { error: 'Error al guardar la visación QF.', details: updateReviewErr.message },
      { status: 500 }
    );
  }

  if (qfStatus === 'APROBADA' || qfStatus === 'APROBADA_CRITERIO_QF') {
    if (order?.id) {
      await supabase
        .from('pharmacy_orders')
        .update({
          status: 'approved_qf',
          total_clp: finalPrice,
          ...(draftOrder
            ? {
                shopify_draft_order_id: draftOrder.draftOrderId,
                shopify_invoice_url: draftOrder.invoiceUrl,
              }
            : {}),
          updated_at: nowIso,
        })
        .eq('id', order.id);
    }

    if (customerEmail) {
      const paymentBlock = draftOrder?.invoiceUrl
        ? `<p>Puedes completar el pago en línea a través del siguiente enlace seguro:</p>
           <p style="margin:24px 0;">
             <a href="${escapeHtml(draftOrder.invoiceUrl)}" style="background:#D0090C;color:#FFFFFF;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Completar pago en Shopify</a>
           </p>`
        : `<p>Tu pedido ya está <strong>habilitado para retiro en sucursal</strong> una vez confirmado el pago en Shopify.</p>`;

      emailResult = await sendPharmacyEmail({
        to: customerEmail,
        subject: `Receta aprobada — Farmacias Dr. Chase (${order?.order_number || review.id})`,
        html: `
          <div style="font-family:Inter,Arial,sans-serif;color:#222222;max-width:560px;margin:0 auto;">
            <h2 style="color:#D0090C;">Tu receta fue aprobada por nuestro Químico Farmacéutico</h2>
            <p>Hola ${escapeHtml(customerName)},</p>
            <p>Ya revisamos y validamos tu receta correspondiente a la solicitud <strong>${escapeHtml(order?.order_number || review.id)}</strong>.</p>
            ${paymentBlock}
            <p><strong>Sucursal de retiro:</strong> ${escapeHtml(branchLabel)}</p>
            <p style="font-size:13px;color:#6B7280;">Recuerda presentar tu cédula de identidad (solo mayores de 18 años) y la receta física original si corresponde a receta retenida (RM 2271 ISP).</p>
          </div>
        `,
      });
    }
  } else if (qfStatus === 'RECHAZADA') {
    if (order?.id) {
      await supabase
        .from('pharmacy_orders')
        .update({ status: 'rejected_qf', updated_at: nowIso })
        .eq('id', order.id);
    }

    if (customerEmail) {
      emailResult = await sendPharmacyEmail({
        to: customerEmail,
        subject: `Actualización de tu solicitud de receta — Farmacias Dr. Chase`,
        html: `
          <div style="font-family:Inter,Arial,sans-serif;color:#222222;max-width:560px;margin:0 auto;">
            <h2 style="color:#D0090C;">No fue posible aprobar tu receta</h2>
            <p>Hola ${escapeHtml(customerName)},</p>
            <p>Nuestro Químico Farmacéutico revisó tu solicitud <strong>${escapeHtml(order?.order_number || review.id)}</strong> y registró la siguiente observación:</p>
            <blockquote style="background:#FEF2F2;border-left:4px solid #D0090C;padding:12px 16px;margin:16px 0;color:#222222;">
              ${escapeHtml(qfNotes)}
            </blockquote>
            <p style="font-size:13px;color:#6B7280;">Si tienes dudas o deseas subir una nueva receta legible, puedes volver a enviarla desde nuestra tienda o acercarte a ${escapeHtml(branchLabel)}.</p>
          </div>
        `,
      });
    }
  }

  return NextResponse.json({
    ok: true,
    qf_status: qfStatus,
    draftOrder,
    emailSent: emailResult.sent,
    emailNote: emailResult.reason,
  });
  } catch (err: any) {
    console.error('[prescriptions/review] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error inesperado al procesar la visación QF.' },
      { status: 500 }
    );
  }
}
