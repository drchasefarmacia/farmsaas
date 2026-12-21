import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { hasValidFileMagicBytes, requireStaffRole } from '@/lib/pharmacy-security';
import { uploadPrivateFile } from '@/lib/storage';

const ALLOWED_EXT = new Set(['pdf', 'jpg', 'jpeg', 'png']);
const MAX_BYTES = 20 * 1024 * 1024; // 20 MB

export async function GET() {
  const auth = await requireStaffRole(['agency_admin', 'client_operator', 'client_viewer']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const supabase = createAdminClient();
  const [{ data: docs, error }, { data: branches }] = await Promise.all([
    supabase
      .from('isp_compliance_documents')
      .select('*, pharmacy_branches(code, name)')
      .order('created_at', { ascending: false }),
    supabase
      .from('pharmacy_branches')
      .select('id, code, name')
      .order('code', { ascending: true }),
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ documents: docs || [], branches: branches || [] });
}

export async function POST(request: NextRequest) {
  const auth = await requireStaffRole(['agency_admin', 'client_operator']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const formData = await request.formData();
  const branchId = String(formData.get('branch_id') || '').trim();
  const docType = String(formData.get('doc_type') || '').trim();
  const docCode = String(formData.get('doc_code') || '').trim();
  const title = String(formData.get('title') || '').trim();
  const version = String(formData.get('version') || '1.0').trim();
  const validFrom = String(formData.get('valid_from') || '').trim();
  const validUntil = String(formData.get('valid_until') || '').trim();
  const approvedBy = String(formData.get('approved_by_dt_name') || '').trim();
  const file = formData.get('file') as File | null;

  if (!branchId || !docType || !docCode || !title || !validFrom || !approvedBy || !file) {
    return NextResponse.json(
      { error: 'Completa todos los campos obligatorios y adjunta el documento.' },
      { status: 400 }
    );
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!ALLOWED_EXT.has(ext) || file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: 'Adjunta un PDF, JPG o PNG de máximo 20 MB.' },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  const safeCode = docCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const storagePath = `${branchId}/${Date.now()}-${safeCode}.${ext}`;
  const buffer = await file.arrayBuffer();

  if (!hasValidFileMagicBytes(buffer, ext)) {
    return NextResponse.json(
      { error: 'El archivo no coincide con un PDF, JPG o PNG válido.' },
      { status: 400 }
    );
  }

  let storedPath: string;
  try {
    const uploaded = await uploadPrivateFile({
      folder: 'isp-documents',
      relativePath: storagePath,
      data: buffer,
      contentType: file.type || 'application/pdf',
    });
    storedPath = uploaded.storedPath;
  } catch (uploadErr: any) {
    return NextResponse.json(
      { error: 'Error al subir archivo al repositorio privado ISP.', details: uploadErr?.message },
      { status: 500 }
    );
  }

  const { data, error } = await supabase
    .from('isp_compliance_documents')
    .insert({
      branch_id: branchId,
      doc_type: docType,
      doc_code: docCode,
      title,
      version,
      valid_from: validFrom,
      valid_until: validUntil || null,
      approved_by_dt_name: approvedBy,
      file_url: storedPath, // ruta privada (R2 o Supabase); se sirve vía URL firmada en GET /api/pharmacy/isp-docs/[id]
    })
    .select('*, pharmacy_branches(code, name)')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ document: data }, { status: 201 });
}
