import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import SidebarNav from '@/components/dashboard/sidebar-nav';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/auth/login');
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('full_name, role, tenant_id')
    .eq('id', user.id)
    .maybeSingle();

  const displayName = profile?.full_name ?? user.email ?? 'Usuario';
  const role = profile?.role ?? 'client';

  return (
    <div className="min-h-screen md:h-screen flex flex-col md:flex-row bg-[#F7F8FA] text-[#222222] md:overflow-hidden font-sans antialiased">
      {/* Sidebar responsive (barra móvil + drawer < md, fija >= md) */}
      <SidebarNav
        userEmail={user.email ?? ''}
        displayName={displayName}
        role={role}
      />

      {/* Main content */}
      <main className="flex-1 min-w-0 md:overflow-y-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
