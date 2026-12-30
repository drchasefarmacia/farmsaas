import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffRole, type StaffRole } from '@/lib/pharmacy-security';

const VALID_ROLES = new Set<StaffRole>(['agency_admin', 'client_operator', 'client_viewer']);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(['agency_admin']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const role = body.role ? (String(body.role) as StaffRole) : undefined;
    const fullName = body.full_name !== undefined ? String(body.full_name).trim() : undefined;

    if (role && !VALID_ROLES.has(role)) {
      return NextResponse.json({ error: 'Rol no válido.' }, { status: 400 });
    }
    if (id === auth.userId && role && role !== 'agency_admin') {
      return NextResponse.json(
        { error: 'No puedes quitarte el rol Admin Farmacia a tu propia cuenta.' },
        { status: 400 }
      );
    }

    const updates: Record<string, string> = {};
    if (role) updates.role = role;
    if (fullName !== undefined) updates.full_name = fullName;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No hay cambios para aplicar.' }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { error } = await supabase
      .from('user_profiles')
      .upsert({ id, ...updates }, { onConflict: 'id' });

    if (error) {
      return NextResponse.json(
        { error: 'No fue posible actualizar el rol del usuario.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[admin/users PATCH] Error:', err);
    return NextResponse.json({ error: 'Error inesperado al actualizar usuario.' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffRole(['agency_admin']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  try {
    const { id } = await context.params;
    if (id === auth.userId) {
      return NextResponse.json(
        { error: 'No puedes eliminar tu propia cuenta mientras tienes sesión activa.' },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const { error } = await supabase.auth.admin.deleteUser(id);
    if (error) {
      return NextResponse.json(
        { error: 'No fue posible eliminar el usuario.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[admin/users DELETE] Error:', err);
    return NextResponse.json({ error: 'Error inesperado al eliminar usuario.' }, { status: 500 });
  }
}
