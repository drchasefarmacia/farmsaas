import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffRole } from '@/lib/pharmacy-security';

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

  const updatePayload: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };

  const textFields = [
    'name',
    'address',
    'commune',
    'region',
    'phone',
    'email',
    'whatsapp_consultas',
    'sanitary_resolution_number',
    'isp_ecommerce_resolution_number',
    'isp_ecommerce_resolution_url',
    'technical_director_name',
    'technical_director_rut',
  ];

  for (const field of textFields) {
    if (body && Object.prototype.hasOwnProperty.call(body, field)) {
      const val = String(body[field] ?? '').trim();
      updatePayload[field] = val === '' ? null : val;
    }
  }

  if (body && Object.prototype.hasOwnProperty.call(body, 'has_cenabast_agreement')) {
    updatePayload.has_cenabast_agreement = Boolean(body.has_cenabast_agreement);
  }
  if (body && Object.prototype.hasOwnProperty.call(body, 'is_active')) {
    updatePayload.is_active = Boolean(body.is_active);
  }
  if (body && Object.prototype.hasOwnProperty.call(body, 'max_dispatch_hours')) {
    updatePayload.max_dispatch_hours = Math.max(1, Number(body.max_dispatch_hours) || 24);
  }
  if (body && Object.prototype.hasOwnProperty.call(body, 'lat')) {
    updatePayload.lat = body.lat !== '' && body.lat != null ? Number(body.lat) : null;
  }
  if (body && Object.prototype.hasOwnProperty.call(body, 'lng')) {
    updatePayload.lng = body.lng !== '' && body.lng != null ? Number(body.lng) : null;
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('pharmacy_branches')
    .update(updatePayload)
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ branch: data });
}
