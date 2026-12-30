import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { Users, ShieldAlert } from 'lucide-react';
import { UsersManager, type ManagedUser } from './users-manager';
import type { StaffRole } from '@/lib/pharmacy-security';

export const revalidate = 0;

export default async function UsersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user?.id || '')
    .maybeSingle();

  if (profile?.role !== 'agency_admin') {
    return (
      <div className="bg-white rounded-2xl border border-[#E5E7EB] p-10 text-center space-y-2 max-w-xl mx-auto">
        <ShieldAlert className="w-10 h-10 text-[#D0090C] mx-auto" />
        <h1 className="text-lg font-bold text-[#222222]">Acceso restringido</h1>
        <p className="text-sm text-[#6B7280]">
          Solo los usuarios con rol <strong>Admin Farmacia</strong> pueden crear cuentas o modificar roles del equipo.
        </p>
      </div>
    );
  }

  const adminClient = createAdminClient();
  const [{ data: authList }, { data: profiles }] = await Promise.all([
    adminClient.auth.admin.listUsers({ perPage: 200 }),
    adminClient.from('user_profiles').select('id, full_name, role, created_at'),
  ]);

  const profileMap = new Map((profiles || []).map((p: any) => [p.id, p]));
  const initialUsers: ManagedUser[] = (authList?.users || [])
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

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-[#222222] flex items-center gap-2.5">
          <Users className="w-7 h-7 text-[#D0090C]" aria-hidden="true" />
          Usuarios y Roles
        </h1>
        <p className="text-sm text-[#6B7280] mt-1">
          Administra las cuentas del equipo de Farmacias Dr. Chase (Químicos Farmacéuticos, Directores Técnicos y Administradores) con trazabilidad individual por usuario.
        </p>
      </div>

      <UsersManager initialUsers={initialUsers} currentUserId={user?.id || ''} />
    </div>
  );
}
