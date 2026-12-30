'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Shield,
  LayoutDashboard,
  Building2,
  Inbox,
  ClipboardList,
  FileText,
  AlertTriangle,
  FileCheck,
  Award,
  Scale,
  KeyRound,
  Settings,
  LogOut,
  Stethoscope,
  ThermometerSnowflake,
  MessageSquareWarning,
  FileCode2,
  Store,
  Users,
  Menu,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  roles?: string[];
}

const pharmacyNavItems: NavItem[] = [
  { href: '/dashboard', label: 'Resumen General', icon: LayoutDashboard },
  { href: '/dashboard/pharmacy/branches', label: 'Sucursales & ERP', icon: Store },
  { href: '/dashboard/pharmacy/prescriptions', label: 'Visación Recetas QF', icon: Stethoscope },
  { href: '/dashboard/pharmacy/dispatch', label: 'Despacho & Frío', icon: ThermometerSnowflake },
  { href: '/dashboard/pharmacy/complaints', label: 'Libro de Reclamos', icon: MessageSquareWarning },
  { href: '/dashboard/pharmacy/isp-docs', label: 'Docs ISP & XML', icon: FileCode2 },
];

const privacyNavItems: NavItem[] = [
  { href: '/dashboard/clients', label: 'Establecimientos', icon: Building2, roles: ['agency_admin'] },
  { href: '/dashboard/rights', label: 'Solicitudes ARSOP+', icon: Inbox },
  { href: '/dashboard/consents', label: 'Evidencia Criptográfica', icon: KeyRound },
  { href: '/dashboard/rat', label: 'Registro RAT', icon: ClipboardList },
  { href: '/dashboard/policy', label: 'Política de Privacidad', icon: FileText },
  { href: '/dashboard/breach', label: 'Gestión de Brechas', icon: AlertTriangle },
  { href: '/dashboard/dpa', label: 'Contratos Encargo (DPA)', icon: FileCheck },
  { href: '/dashboard/eipd', label: 'Evaluación EIPD (Salud)', icon: Scale },
  { href: '/dashboard/certificate', label: 'Sello & Certificado', icon: Award },
  { href: '/dashboard/users', label: 'Usuarios y Roles', icon: Users, roles: ['agency_admin'] },
  { href: '/dashboard/settings', label: 'Configuración', icon: Settings },
];

interface SidebarNavProps {
  userEmail: string;
  displayName: string;
  role: string;
}

export default function SidebarNav({ userEmail, displayName, role }: SidebarNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Cerrar drawer al cambiar de ruta o presionar Escape
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push('/auth/login');
    router.refresh();
  }

  const visiblePrivacyItems = privacyNavItems.filter(
    (item) => !item.roles || item.roles.includes(role)
  );

  const initials = displayName
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const isAgency = role === 'agency_admin';

  const renderNavLink = (item: NavItem) => {
    const isActive =
      item.href === '/dashboard'
        ? pathname === '/dashboard'
        : pathname.startsWith(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={isActive ? 'page' : undefined}
        className={cn(
          'flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-sm font-medium transition-all group relative',
          isActive
            ? 'bg-[#FEF2F2] text-[#D0090C] font-semibold border border-red-200'
            : 'text-[#222222] hover:bg-[#F7F8FA] border border-transparent'
        )}
      >
        <item.icon
          aria-hidden="true"
          className={cn(
            'w-4 h-4 flex-shrink-0 transition-colors',
            isActive ? 'text-[#D0090C]' : 'text-[#6B7280] group-hover:text-[#222222]'
          )}
        />
        <span className="flex-1 truncate">{item.label}</span>
        {isActive && (
          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#D0090C]" />
        )}
      </Link>
    );
  };

  return (
    <>
      {/* Barra superior móvil (< md) */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-[#D0090C] text-white shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <Shield aria-hidden="true" className="w-5 h-5 shrink-0" />
          <span className="font-bold text-sm truncate">Farmacias Dr. Chase · ISP</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
          aria-expanded={mobileOpen}
          aria-controls="dashboard-sidebar"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-white/15"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Backdrop móvil */}
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className="md:hidden fixed inset-0 z-40 bg-black/40"
        />
      )}

      {/* Sidebar (drawer en móvil, fija en md+) */}
      <aside
        id="dashboard-sidebar"
        aria-label="Navegación principal"
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-72 md:w-64 md:static md:translate-x-0 transition-transform duration-200 bg-white text-[#222222] flex flex-col border-r border-[#E5E7EB] shadow-lg md:shadow-none select-none',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Brand Header */}
        <div className="px-5 py-4 border-b border-[#E5E7EB] bg-[#D0090C] text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Shield aria-hidden="true" className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-white font-bold text-sm tracking-tight truncate">Dr. Chase ISP</span>
              </div>
              <p className="text-white/85 text-xs font-medium leading-none mt-1">
                RM 2271 · Ley 21.719
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar menú"
            className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-white/15 text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role Indicator */}
        <div className="px-4 pt-4 pb-1">
          <div className="px-3 py-2 rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] flex items-center justify-between gap-2">
            <span className="text-xs text-[#6B7280]">Rol activo</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#ECFDF5] text-[#166534] border border-green-200">
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#166534]" />
              {isAgency ? 'Admin Farmacia' : 'Operador QF'}
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
          <div className="px-3 pb-1.5 pt-2 text-xs font-bold text-[#D0090C] uppercase tracking-wider">
            Operación Farmacia (ISP)
          </div>
          {pharmacyNavItems.map(renderNavLink)}

          <div className="px-3 pb-1.5 pt-4 text-xs font-bold text-[#6B7280] uppercase tracking-wider">
            Privacidad (Ley 21.719)
          </div>
          {visiblePrivacyItems.map(renderNavLink)}
        </nav>

        {/* User Footer Profile */}
        <div className="p-3 border-t border-[#E5E7EB] bg-[#F7F8FA]">
          <div className="flex items-center gap-3 px-2.5 py-2 rounded-lg bg-white border border-[#E5E7EB] mb-2">
            <div className="w-8 h-8 rounded-lg bg-[#D0090C] flex items-center justify-center flex-shrink-0 text-white font-bold text-xs">
              {initials || 'QF'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[#222222] text-xs font-semibold truncate leading-tight">
                {displayName}
              </p>
              <p className="text-[#6B7280] text-xs truncate leading-tight mt-0.5 font-mono">
                {userEmail}
              </p>
            </div>
          </div>

          <button
            onClick={handleSignOut}
            type="button"
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[#D0090C] hover:bg-[#FEF2F2] border border-transparent hover:border-red-200 transition-all"
          >
            <LogOut aria-hidden="true" className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>
    </>
  );
}
