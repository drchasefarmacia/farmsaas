import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffRole } from '@/lib/pharmacy-security';

export async function GET() {
  const auth = await requireStaffRole(['agency_admin', 'client_operator', 'client_viewer']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('pharmacy_branches')
    .select('*')
    .order('code', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ branches: data || [] });
}

export async function POST(request: NextRequest) {
  const auth = await requireStaffRole(['agency_admin', 'client_operator']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const body = await request.json();
  const code = String(body?.code || '').trim().toUpperCase();
  const name = String(body?.name || '').trim();
  const address = String(body?.address || '').trim();
  const commune = String(body?.commune || '').trim();
  const region = String(body?.region || '').trim();

  if (!code || !name || !address || !commune || !region) {
    return NextResponse.json(
      { error: 'Código, nombre, dirección, comuna y región son obligatorios.' },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('pharmacy_branches')
    .insert({
      code,
      name,
      address,
      commune,
      region,
      phone: String(body?.phone || '').trim() || '+56 9 0000 0000',
      email: String(body?.email || '').trim() || 'contacto@farmaciasdrchase.cl',
      whatsapp_consultas: String(body?.whatsapp_consultas || '').trim() || null,
      sanitary_resolution_number:
        String(body?.sanitary_resolution_number || '').trim() || 'Por completar',
      isp_ecommerce_resolution_number:
        String(body?.isp_ecommerce_resolution_number || '').trim() || null,
      technical_director_name:
        String(body?.technical_director_name || '').trim() || 'Por completar',
      technical_director_rut:
        String(body?.technical_director_rut || '').trim() || 'Por completar',
      has_cenabast_agreement: Boolean(body?.has_cenabast_agreement ?? true),
      max_dispatch_hours: Number(body?.max_dispatch_hours || 24),
      lat: body?.lat !== '' && body?.lat != null ? Number(body.lat) : null,
      lng: body?.lng !== '' && body?.lng != null ? Number(body.lng) : null,
      is_active: Boolean(body?.is_active ?? true),
    })
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ branch: data }, { status: 201 });
}
