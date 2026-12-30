import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffRole, type StaffRole } from '@/lib/pharmacy-security';

const VALID_ROLES = new Set<StaffRole>(['agency_admin', 'client_operator', 'client_viewer']);

export async function GET() {
  const auth = await requireStaffRole(['agency_admin']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  try {
    const supabase = createAdminClient();
    const { data: authList, error: authErr } = await supabase.auth.admin.listUsers({
      perPage: 200,
    });
    if (authErr) {
      return NextResponse.json(
        { error: 'No fue posible listar los usuarios.' },
        { status: 500 }
      );
    }

    const { data: profiles } = await supabase
      .from('user_profiles')
      .select('id, full_name, role, created_at');

    const profileMap = new Map(
      (profiles || []).map((p: any) => [p.id, p])
    );

    const users = (authList?.users || [])
      .map((u) => {
        const p = profileMap.get(u.id);
        return {
          id: u.id,
          email: u.email || '',
          full_name: p?.full_name || (u.user_metadata?.full_name as string) || '',
          role: (p?.role as StaffRole) || 'client_viewer',
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at || null,
        };
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return NextResponse.json({ users });
  } catch (err) {
    console.error('[admin/users GET] Error:', err);
    return NextResponse.json({ error: 'Error inesperado al listar usuarios.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireStaffRole(['agency_admin']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  try {
    const body = await request.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const fullName = String(body.full_name || '').trim();
    const role = String(body.role || 'client_operator') as StaffRole;

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Ingresa un correo electrónico válido.' }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: 'La contraseña temporal debe tener al menos 8 caracteres.' },
        { status: 400 }
      );
    }
    if (!fullName) {
      return NextResponse.json({ error: 'Ingresa el nombre completo del usuario.' }, { status: 400 });
    }
    if (!VALID_ROLES.has(role)) {
      return NextResponse.json({ error: 'Rol seleccionado no válido.' }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createErr || !created?.user) {
      const msg = createErr?.message?.includes('already been registered')
        ? 'Ya existe un usuario registrado con ese correo.'
        : createErr?.message || 'No fue posible crear el usuario.';
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const { error: profileErr } = await supabase
      .from('user_profiles')
      .upsert(
        {
          id: created.user.id,
          full_name: fullName,
          role,
        },
        { onConflict: 'id' }
      );

    if (profileErr) {
      console.error('[admin/users POST] Profile upsert error:', profileErr);
      return NextResponse.json(
        { error: 'Usuario creado en Auth, pero falló la asignación de rol en perfil.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        user: {
          id: created.user.id,
          email: created.user.email || email,
          full_name: fullName,
          role,
          created_at: created.user.created_at,
          last_sign_in_at: null,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[admin/users POST] Error:', err);
    return NextResponse.json({ error: 'Error inesperado al crear el usuario.' }, { status: 500 });
  }
}
