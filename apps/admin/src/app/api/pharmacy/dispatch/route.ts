import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffRole } from '@/lib/pharmacy-security';

function checkTempRange(tempC: number, condition: string): boolean {
  if (condition === 'cold_2_8') return tempC >= 2 && tempC <= 8;
  if (condition === 'frozen') return tempC <= -15;
  return tempC >= 15 && tempC <= 25;
}

export async function GET() {
  const auth = await requireStaffRole(['agency_admin', 'client_operator', 'client_viewer']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const supabase = createAdminClient();
  const [{ data: logs, error: logErr }, { data: orders }, { data: branches }] = await Promise.all([
    supabase
      .from('dispatch_temperature_logs')
      .select('*, pharmacy_branches(code, name), pharmacy_orders(order_number, buyer_full_name, delivery_address, delivery_commune, requires_cold_chain)')
      .order('recorded_at', { ascending: false })
      .limit(100),
    supabase
      .from('pharmacy_orders')
      .select('id, order_number, branch_id, buyer_full_name, buyer_rut, buyer_phone, delivery_address, delivery_commune, delivery_type, requires_cold_chain, status')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('pharmacy_branches')
      .select('id, code, name, address, commune')
      .order('code', { ascending: true }),
  ]);

  if (logErr) {
    return NextResponse.json({ error: logErr.message }, { status: 500 });
  }

  return NextResponse.json({
    logs: logs || [],
    orders: orders || [],
    branches: branches || [],
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireStaffRole(['agency_admin', 'client_operator']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const body = await request.json();
  const orderId = String(body?.order_id || '').trim();
  const branchId = String(body?.branch_id || '').trim();
  const checkpoint = String(body?.checkpoint || 'departure_pharmacy').trim();
  const storageCondition = String(body?.storage_condition || 'ambient_15_25').trim();
  const tempC = Number(body?.temperature_c);
  const humidityPct = Number(body?.humidity_pct);
  const deviceSerial = String(body?.device_serial || '').trim();

  if (!orderId || !branchId || !deviceSerial || Number.isNaN(tempC) || Number.isNaN(humidityPct)) {
    return NextResponse.json(
      { error: 'Pedido, sucursal, serie del equipo, temperatura y humedad son obligatorios.' },
      { status: 400 }
    );
  }

  if (!['departure_pharmacy', 'in_transit', 'delivery_patient'].includes(checkpoint)) {
    return NextResponse.json({ error: 'Punto de control inválido.' }, { status: 400 });
  }

  const withinRange = checkTempRange(tempC, storageCondition);
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from('dispatch_temperature_logs')
    .insert({
      order_id: orderId,
      branch_id: branchId,
      checkpoint,
      temperature_c: tempC,
      humidity_pct: humidityPct,
      device_serial: deviceSerial,
      within_approved_range: withinRange,
      recorded_by: auth.userId,
      recipient_full_name: String(body?.recipient_full_name || '').trim() || null,
      recipient_rut: String(body?.recipient_rut || '').trim() || null,
      recipient_is_adult:
        checkpoint === 'delivery_patient' ? Boolean(body?.recipient_is_adult) : null,
      delivery_conforme:
        checkpoint === 'delivery_patient' ? Boolean(body?.delivery_conforme ?? true) : null,
      incident_type: String(body?.incident_type || 'none').trim() || 'none',
      incident_notes: String(body?.incident_notes || '').trim() || null,
    })
    .select('*, pharmacy_branches(code, name), pharmacy_orders(order_number, buyer_full_name)')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (checkpoint === 'departure_pharmacy') {
    await supabase
      .from('pharmacy_orders')
      .update({ status: 'dispatched', updated_at: new Date().toISOString() })
      .eq('id', orderId);
  } else if (checkpoint === 'delivery_patient') {
    await supabase
      .from('pharmacy_orders')
      .update({ status: 'delivered', updated_at: new Date().toISOString() })
      .eq('id', orderId);
  }

  return NextResponse.json({ log: data, withinRange }, { status: 201 });
}
