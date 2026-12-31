import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  escapeHtml,
  getCorsHeaders,
  hasValidFileMagicBytes,
  isValidChileanRut,
  sendPharmacyEmail,
} from '@/lib/pharmacy-security';
import { isAdultAtLeast18 } from '@farmacia-isp/rules';
import { uploadPrivateFile } from '@/lib/storage';

const ALLOWED_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp']);
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_PRESCRIPTION_FILES = 5;

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request, 'POST, OPTIONS'),
  });
}

export async function POST(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request, 'POST, OPTIONS');

  try {
    const formData = await request.formData();
    const buyerFullName = String(formData.get('buyer_full_name') || '').trim();
    const buyerRut = String(formData.get('buyer_rut') || '').trim();
    const buyerBirthDateStr = String(formData.get('buyer_birth_date') || '').trim();
    const buyerEmail = String(formData.get('buyer_email') || '').trim();
    const buyerPhone = String(formData.get('buyer_phone') || '').trim();
    const branchCode = String(formData.get('branch_code') || '').trim();
    const productTitle = String(formData.get('product_title') || 'Medicamento con receta').trim();
    const rawCartItems = String(formData.get('cart_items') || '').trim();
    const checkoutMode = String(formData.get('checkout_mode') || 'immediate_checkout').trim();
    const rawPriceClp = Number(formData.get('product_price_clp') || 0);
    const productPriceClp = Number.isFinite(rawPriceClp) && rawPriceClp > 0 ? Math.round(rawPriceClp) : 0;

    // Soportar carga dinámica múltiple (`prescription_files`) + retrocompatibilidad (`prescription_file` / `prescription_file_2`)
    const dynamicFiles = formData
      .getAll('prescription_files')
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);
    const legacy1 = formData.get('prescription_file');
    const legacy2 = formData.get('prescription_file_2');
    const filesToProcess: File[] = dynamicFiles.length > 0
      ? dynamicFiles
      : [legacy1, legacy2].filter((entry): entry is File => entry instanceof File && entry.size > 0);

    if (!buyerRut || !buyerBirthDateStr || !buyerEmail || !buyerPhone || !branchCode || filesToProcess.length === 0) {
      return NextResponse.json(
        { error: 'Faltan campos obligatorios o al menos un archivo de receta médica.' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (filesToProcess.length > MAX_PRESCRIPTION_FILES) {
      return NextResponse.json(
        { error: `Puedes adjuntar un máximo de ${MAX_PRESCRIPTION_FILES} recetas por pedido.` },
        { status: 400, headers: corsHeaders }
      );
    }

    let summaryTitle = productTitle;
    if (rawCartItems) {
      try {
        const parsed = JSON.parse(rawCartItems);
        if (Array.isArray(parsed) && parsed.length > 0) {
          summaryTitle = parsed
            .slice(0, 10)
            .map((it: any) => `${String(it.title || 'Producto')} x${Number(it.quantity || 1)}`)
            .join(', ');
        }
      } catch {
        // Ignorar JSON malformado y usar productTitle
      }
    }

    if (!isValidChileanRut(buyerRut)) {
      return NextResponse.json(
        { error: 'Ingresa un RUT chileno válido (ej. 12.345.678-5).' },
        { status: 400, headers: corsHeaders }
      );
    }

    // Validación de archivos (tipo y tamaño máximo 10 MB por archivo)
    for (let i = 0; i < filesToProcess.length; i++) {
      const f = filesToProcess[i];
      const fExt = (f.name.split('.').pop() || '').toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(fExt)) {
        return NextResponse.json(
          { error: `Formato no permitido en la receta ${i + 1}. Adjunta en PDF, JPG, PNG o WEBP.` },
          { status: 400, headers: corsHeaders }
        );
      }
      if (f.size <= 0 || f.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: `La receta ${i + 1} supera el tamaño máximo de 10 MB.` },
          { status: 400, headers: corsHeaders }
        );
      }
    }
    const ext = (filesToProcess[0].name.split('.').pop() || '').toLowerCase();

    // Validación estricta mayoría de edad (RM 2271)
    if (!isAdultAtLeast18(new Date(buyerBirthDateStr))) {
      return NextResponse.json(
        { error: 'La solicitud de medicamentos está restringida a mayores de 18 años.' },
        { status: 400, headers: corsHeaders }
      );
    }

    const supabase = createAdminClient();

    // Resolver sucursal autorizada por código (obligatorio)
    const { data: branch, error: branchErr } = await supabase
      .from('pharmacy_branches')
      .select('id, code, name, address, commune')
      .eq('code', branchCode)
      .eq('is_active', true)
      .maybeSingle();

    if (branchErr || !branch) {
      return NextResponse.json(
        { error: `La sucursal seleccionada (${branchCode}) no está disponible.` },
        { status: 400, headers: corsHeaders }
      );
    }

    // Subir receta(s) al repositorio privado (Cloudflare R2 si está configurado, o Supabase Storage)
    const safeRut = buyerRut.replace(/[^0-9kK]/g, '') || 'rut';
    const stamp = Date.now();
    const uploadedPaths: string[] = [];

    for (let i = 0; i < filesToProcess.length; i++) {
      const f = filesToProcess[i];
      const fExt = (f.name.split('.').pop() || '').toLowerCase();
      const suffix = filesToProcess.length > 1 ? `-${i + 1}` : '';
      const safePath = `${branch.code}/${stamp}-${safeRut}${suffix}.${fExt}`;
      const arrayBuffer = await f.arrayBuffer();

      if (!hasValidFileMagicBytes(arrayBuffer, fExt)) {
        return NextResponse.json(
          { error: `La receta ${i + 1} no coincide con un PDF, JPG, PNG o WEBP válido.` },
          { status: 400, headers: corsHeaders }
        );
      }

      try {
        const uploaded = await uploadPrivateFile({
          folder: 'prescriptions',
          relativePath: safePath,
          data: arrayBuffer,
          contentType: f.type || 'application/octet-stream',
        });
        uploadedPaths.push(uploaded.storedPath);
      } catch (uploadErr: any) {
        console.error('[prescriptions/submit] Upload error:', uploadErr);
        return NextResponse.json(
          { error: 'Error al almacenar la receta en el repositorio privado.' },
          { status: 500, headers: corsHeaders }
        );
      }
    }

    const storedPath =
      uploadedPaths.length > 1 ? JSON.stringify(uploadedPaths) : uploadedPaths[0];

    // Crear orden preliminar pendiente de visación QF (sin cobro todavía)
    const orderNumber = `RX-${Date.now()}`;
    const { data: order, error: orderError } = await supabase
      .from('pharmacy_orders')
      .insert({
        order_number: orderNumber,
        branch_id: branch.id,
        buyer_full_name: buyerFullName || buyerEmail,
        buyer_rut: buyerRut,
        buyer_birth_date: buyerBirthDateStr,
        is_adult_verified: true,
        buyer_email: buyerEmail,
        buyer_phone: buyerPhone,
        delivery_type: 'pickup',
        requires_prescription: true,
        total_clp: productPriceClp,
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
        branch_id: branch.id,
        buyer_rut: buyerRut,
        prescription_format: ext === 'pdf' ? 'electronica' : 'digitalizada',
        encrypted_file_path: storedPath,
        qf_status: 'PENDIENTE',
        qf_notes:
          checkoutMode === 'immediate_checkout'
            ? `Carrito Shopify (Pago inmediato): ${summaryTitle}`
            : `Solicitud desde Shopify: ${summaryTitle}`,
      })
      .select('id')
      .single();

    if (reviewError) {
      return NextResponse.json(
        { error: 'No fue posible registrar la visación QF.', details: reviewError.message },
        { status: 500, headers: corsHeaders }
      );
    }

    const branchLabel = branch.address
      ? `${branch.name} (${branch.address}, ${branch.commune || ''})`
      : branch.name;

    const isImmediate = checkoutMode === 'immediate_checkout';
    const emailResult = await sendPharmacyEmail({
      to: buyerEmail,
      subject: `Recibimos tu receta médica — Farmacias Dr. Chase (${orderNumber})`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;color:#222222;max-width:560px;margin:0 auto;">
          <h2 style="color:#D0090C;">Recibimos tu receta médica</h2>
          <p>Hola ${escapeHtml(buyerFullName || 'Paciente')},</p>
          <p>Te confirmamos que recibimos tu solicitud <strong>${escapeHtml(orderNumber)}</strong> (${filesToProcess.length} ${filesToProcess.length === 1 ? 'receta adjunta' : 'recetas adjuntas'}) para: <strong>${escapeHtml(summaryTitle)}</strong>.</p>
          ${
            isImmediate
              ? '<p>Una vez completado tu pago en Shopify, nuestro Químico Farmacéutico validará tu receta previo al retiro en sucursal y te notificaremos a este correo cuando esté lista.</p>'
              : '<p>Nuestro Químico Farmacéutico la estará validando y, una vez aprobada, recibirás el <strong>enlace de pago en este mismo correo en las próximas horas</strong>.</p>'
          }
          <p><strong>Sucursal seleccionada para retiro:</strong> ${escapeHtml(branchLabel)}</p>
          <p style="font-size:13px;color:#6B7280;">Recuerda que al momento del retiro en farmacia se verificará tu cédula de identidad (solo mayores de 18 años) y la receta física original si corresponde (RM 2271 ISP).</p>
        </div>
      `,
    });

    return NextResponse.json(
      { ok: true, reviewId: review.id, orderNumber, filesCount: filesToProcess.length, emailSent: emailResult.sent },
      { status: 201, headers: corsHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error inesperado al procesar la receta.' },
      { status: 500, headers: corsHeaders }
    );
  }
}
