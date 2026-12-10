'use client';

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
  {
    href: '/dashboard',
    label: 'Resumen General',
    icon: LayoutDashboard,
  },
  {
    href: '/dashboard/pharmacy/branches',
    label: 'Sucursales & ERP',
    icon: Store,
  },
  {
    href: '/dashboard/pharmacy/prescriptions',
    label: 'Visación Recetas QF',
    icon: Stethoscope,
  },
  {
    href: '/dashboard/pharmacy/dispatch',
    label: 'Despacho & Frío',
    icon: ThermometerSnowflake,
  },
  {
    href: '/dashboard/pharmacy/complaints',
    label: 'Libro de Reclamos',
    icon: MessageSquareWarning,
  },
  {
    href: '/dashboard/pharmacy/isp-docs',
    label: 'Docs ISP & XML',
    icon: FileCode2,
  },
];

const privacyNavItems: NavItem[] = [
  {
    href: '/dashboard/clients',
    label: 'Establecimientos',
    icon: Building2,
    roles: ['agency_admin'],
  },
  {
    href: '/dashboard/rights',
    label: 'Solicitudes ARSOP+',
    icon: Inbox,
  },
  {
    href: '/dashboard/consents',
    label: 'Evidencia Criptográfica',
    icon: KeyRound,
  },
  {
    href: '/dashboard/rat',
    label: 'Registro RAT',
    icon: ClipboardList,
  },
  {
    href: '/dashboard/policy',
    label: 'Política de Privacidad',
    icon: FileText,
  },
  {
    href: '/dashboard/breach',
    label: 'Gestión de Brechas',
    icon: AlertTriangle,
  },
  {
    href: '/dashboard/dpa',
    label: 'Contratos Encargo (DPA)',
    icon: FileCheck,
  },
  {
    href: '/dashboard/eipd',
    label: 'Evaluación EIPD (Salud)',
    icon: Scale,
  },
  {
    href: '/dashboard/certificate',
    label: 'Sello & Certificado',
    icon: Award,
  },
  {
    href: '/dashboard/settings',
    label: 'Configuración',
    icon: Settings,
  },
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
        className={cn(
          'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all group relative',
          isActive
            ? 'bg-emerald-500/15 text-emerald-300 font-semibold border border-emerald-500/30 shadow-sm'
            : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
        )}
      >
        <item.icon
          className={cn(
            'w-4 h-4 flex-shrink-0 transition-colors',
            isActive ? 'text-emerald-400' : 'text-slate-400 group-hover:text-slate-200'
          )}
        />
        <span className="flex-1 truncate">{item.label}</span>
        {isActive && (
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400" />
        )}
      </Link>
    );
  };

  return (
    <aside className="w-64 min-h-screen bg-[#0B1120] text-slate-300 flex flex-col border-r border-slate-800/80 shadow-2xl relative select-none">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-slate-800/60 bg-gradient-to-b from-[#0e1628] to-[#0B1120]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 via-teal-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/25 ring-1 ring-white/15">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-white font-bold text-sm tracking-tight">Farmacia ISP</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                SAAS
              </span>
            </div>
            <p className="text-slate-400 text-[11px] font-medium leading-none mt-1">
              RM 2271 · Ley 21.719
            </p>
          </div>
        </div>
      </div>

      {/* Role Indicator Banner */}
      <div className="px-4 pt-4 pb-1">
        <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800/70 flex items-center justify-between">
          <span className="text-xs text-slate-400">Rol activo</span>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-wide border',
              isAgency
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                : 'bg-blue-500/10 text-blue-400 border-blue-500/25'
            )}
          >
            <span
              className={cn(
                'w-1.5 h-1.5 rounded-full',
                isAgency ? 'bg-emerald-400 animate-pulse' : 'bg-blue-400'
              )}
            />
            {isAgency ? 'Admin Farmacia' : 'Operador QF'}
          </span>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
        <div className="px-3 pb-1.5 pt-2 text-[10px] font-bold text-emerald-400/80 uppercase tracking-wider">
          Operación Farmacia (ISP)
        </div>
        {pharmacyNavItems.map(renderNavLink)}

        <div className="px-3 pb-1.5 pt-4 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
          Privacidad (Ley 21.719)
        </div>
        {visiblePrivacyItems.map(renderNavLink)}
      </nav>

      {/* User Footer Profile */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/40">
        <div className="flex items-center gap-3 px-2 py-2 rounded-lg bg-slate-900/60 border border-slate-800/70 mb-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-emerald-600 to-teal-600 flex items-center justify-center flex-shrink-0 shadow-sm text-white font-bold text-xs ring-1 ring-white/10">
            {initials || 'QF'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white text-xs font-semibold truncate leading-tight">
              {displayName}
            </p>
            <p className="text-slate-400 text-[10px] truncate leading-tight mt-0.5 font-mono">
              {userEmail}
            </p>
          </div>
        </div>

        <button
          onClick={handleSignOut}
          type="button"
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-red-300 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-all"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </aside>
  );
}
