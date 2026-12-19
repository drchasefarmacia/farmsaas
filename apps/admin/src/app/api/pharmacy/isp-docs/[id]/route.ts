import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffRole } from '@/lib/pharmacy-security';
import { deletePrivateFile, getSignedPrivateUrl } from '@/lib/storage';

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

  try {
    const signedUrl = await getSignedPrivateUrl('isp-documents', doc.file_url, 300);
    return NextResponse.json({ signedUrl, expiresInSeconds: 300 });
  } catch (signErr: any) {
    return NextResponse.json(
      { error: 'No fue posible generar enlace seguro.', details: signErr?.message },
      { status: 500 }
    );
  }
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

  if (doc.file_url) {
    await deletePrivateFile('isp-documents', doc.file_url);
  }

  const { error } = await supabase.from('isp_compliance_documents').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
