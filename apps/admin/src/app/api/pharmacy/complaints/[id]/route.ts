import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  escapeHtml,
  requireStaffRole,
  sendPharmacyEmail,
} from '@/lib/pharmacy-security';

const VALID_STATUSES = ['ingresado', 'en_revision_dt', 'resuelto'];

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(['agency_admin', 'client_operator']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const { id } = await context.params;
  const body = await request.json();
  const status = String(body?.status || '').trim();
  const resolutionText = String(body?.dt_resolution_text || '').trim();

  if (!VALID_STATUSES.includes(status)) {
    return NextResponse.json({ error: 'Estado de reclamo inválido.' }, { status: 400 });
  }

  if (status === 'resuelto' && !resolutionText) {
    return NextResponse.json(
      { error: 'Debes redactar la respuesta del Director Técnico para cerrar el reclamo.' },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from('pharmacy_complaints')
    .update({
      status,
      dt_resolution_text: resolutionText || null,
      resolved_by_dt: status === 'resuelto' ? auth.userId : null,
      resolved_at: status === 'resuelto' ? nowIso : null,
    })
    .eq('id', id)
    .select('*, pharmacy_branches(code, name)')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Reclamo no encontrado.' },
      { status: error ? 500 : 404 }
    );
  }

  let emailSent = false;
  if (status === 'resuelto' && data.complainant_email) {
    const emailRes = await sendPharmacyEmail({
      to: data.complainant_email,
      subject: `Respuesta a tu reclamo ${data.complaint_code} — Farmacias Dr. Chase`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;color:#222222;max-width:560px;margin:0 auto;">
          <h2 style="color:#D0090C;">Respuesta del Director Técnico</h2>
          <p>Hola ${escapeHtml(data.complainant_full_name)},</p>
          <p>Hemos registrado una respuesta para tu reclamo <strong>${escapeHtml(data.complaint_code)}</strong>:</p>
          <blockquote style="background:#F7F8FA;border-left:4px solid #D0090C;padding:12px 16px;margin:16px 0;color:#222222;">
            ${escapeHtml(resolutionText)}
          </blockquote>
          <p style="font-size:13px;color:#6B7280;">Conforme a la Resolución RM 2271 del ISP, esta resolución se encuentra disponible de forma anonimizada en el Libro de Reclamos Electrónico de nuestra tienda.</p>
        </div>
      `,
    });
    emailSent = emailRes.sent;
  }

  return NextResponse.json({ complaint: data, emailSent });
}
