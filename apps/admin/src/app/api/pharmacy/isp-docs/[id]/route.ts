import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffRole } from '@/lib/pharmacy-security';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(['agency_admin', 'client_operator', 'client_viewer']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const { id } = await context.params;
  const supabase = createAdminClient();
  const { data: doc, error } = await supabase
    .from('isp_compliance_documents')
    .select('id, file_url')
    .eq('id', id)
    .single();

  if (error || !doc) {
    return NextResponse.json({ error: 'Documento no encontrado.' }, { status: 404 });
  }

  // Si ya es una URL externa https, devolverla; si es ruta de bucket privado, firmar por 5 min
  if (doc.file_url.startsWith('http://') || doc.file_url.startsWith('https://')) {
    return NextResponse.json({ signedUrl: doc.file_url });
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from('isp-documents')
    .createSignedUrl(doc.file_url, 300);

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json(
      { error: 'No fue posible generar enlace seguro.', details: signErr?.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ signedUrl: signed.signedUrl, expiresInSeconds: 300 });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(['agency_admin', 'client_operator']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const { id } = await context.params;
  const supabase = createAdminClient();

  const { data: doc } = await supabase
    .from('isp_compliance_documents')
    .select('id, file_url')
    .eq('id', id)
    .maybeSingle();

  if (!doc) {
    return NextResponse.json({ error: 'Documento no encontrado.' }, { status: 404 });
  }

  if (doc.file_url && !doc.file_url.startsWith('http')) {
    await supabase.storage.from('isp-documents').remove([doc.file_url]);
  }

  const { error } = await supabase.from('isp_compliance_documents').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
