import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffRole } from '@/lib/pharmacy-security';

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Exportador XML estructurado para interoperabilidad con el ISP (RM 2271, Sección II.8).
 * Restringido a personal QF/DT/admin autenticado.
 */
export async function GET() {
  const auth = await requireStaffRole(['agency_admin', 'client_operator']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const supabase = createAdminClient();

  const [{ data: branches }, { data: reviews }, { data: complaints }, { data: tempLogs }] =
    await Promise.all([
      supabase.from('pharmacy_branches').select('*'),
      supabase
        .from('prescriptions_qf_review')
        .select('id, branch_id, qf_status, prescription_format, reviewed_at, created_at')
        .limit(500),
      supabase.from('public_pharmacy_complaints').select('*').limit(500),
      supabase
        .from('dispatch_temperature_logs')
        .select('id, branch_id, checkpoint, temperature_c, humidity_pct, within_approved_range, recorded_at')
        .limit(500),
    ]);

  const generatedAt = new Date().toISOString();

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ReporteInteroperabilidadISP version="1.0" normativa="RM-2271-2022" generadoEn="${escapeXml(generatedAt)}">
  <Establecimientos total="${(branches || []).length}">
${(branches || [])
  .map(
    (b: any) => `    <Sucursal codigo="${escapeXml(b.code)}" cenabast="${Boolean(b.has_cenabast_agreement)}">
      <Nombre>${escapeXml(b.name)}</Nombre>
      <Comuna>${escapeXml(b.commune)}</Comuna>
      <ResolucionSanitaria>${escapeXml(b.sanitary_resolution_number)}</ResolucionSanitaria>
      <ResolucionEcommerceISP>${escapeXml(b.isp_ecommerce_resolution_number || 'EN_TRAMITE')}</ResolucionEcommerceISP>
      <DirectorTecnico>${escapeXml(b.technical_director_name)}</DirectorTecnico>
    </Sucursal>`
  )
  .join('\n')}
  </Establecimientos>
  <VisacionesRecetasQF total="${(reviews || []).length}">
${(reviews || [])
  .map(
    (r: any) =>
      `    <Visacion id="${escapeXml(r.id)}" sucursalId="${escapeXml(r.branch_id)}" estado="${escapeXml(r.qf_status)}" formato="${escapeXml(r.prescription_format)}" fecha="${escapeXml(r.reviewed_at || r.created_at)}" />`
  )
  .join('\n')}
  </VisacionesRecetasQF>
  <LibroReclamosAnonimizado total="${(complaints || []).length}">
${(complaints || [])
  .map(
    (c: any) =>
      `    <Reclamo codigo="${escapeXml(c.complaint_code)}" categoria="${escapeXml(c.category)}" estado="${escapeXml(c.status)}" fecha="${escapeXml(c.created_at)}" />`
  )
  .join('\n')}
  </LibroReclamosAnonimizado>
  <ControlCadenaFrioYAmbiente total="${(tempLogs || []).length}">
${(tempLogs || [])
  .map(
    (t: any) =>
      `    <RegistroTermico id="${escapeXml(t.id)}" punto="${escapeXml(t.checkpoint)}" tempC="${escapeXml(t.temperature_c)}" humedadPct="${escapeXml(t.humidity_pct)}" enRango="${Boolean(t.within_approved_range)}" fecha="${escapeXml(t.recorded_at)}" />`
  )
  .join('\n')}
  </ControlCadenaFrioYAmbiente>
</ReporteInteroperabilidadISP>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="reporte-isp-${generatedAt.slice(0, 10)}.xml"`,
    },
  });
}
