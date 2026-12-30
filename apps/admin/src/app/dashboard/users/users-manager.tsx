'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserPlus, Trash2, ShieldCheck, Stethoscope, Eye } from 'lucide-react';
import type { StaffRole } from '@/lib/pharmacy-security';

export interface ManagedUser {
  id: string;
  email: string;
  full_name: string;
  role: StaffRole;
  created_at: string;
  last_sign_in_at: string | null;
}

const ROLE_META: Record<StaffRole, { label: string; desc: string; badge: string }> = {
  agency_admin: {
    label: 'Admin Farmacia',
    desc: 'Acceso total: sucursales, recetas QF, reclamos, eliminación, configuración y gestión de usuarios.',
    badge: 'bg-[#FEF2F2] text-[#D0090C] border-red-200',
  },
  client_operator: {
    label: 'Químico Farmacéutico / Operador',
    desc: 'Visación de recetas QF, generación de Draft Orders, despacho/cadena de frío, reclamos y docs ISP.',
    badge: 'bg-[#ECFDF5] text-[#166534] border-green-200',
  },
  client_viewer: {
    label: 'Solo Lectura',
    desc: 'Consulta de reportes y auditoría sanitaria sin permisos de modificación.',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export function UsersManager({
  initialUsers,
  currentUserId,
}: {
  initialUsers: ManagedUser[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [users, setUsers] = useState<ManagedUser[]>(initialUsers);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<StaffRole>('client_operator');
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No fue posible crear el usuario.');

      setUsers((prev) => [data.user, ...prev]);
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('client_operator');
      setFeedback({ text: `Usuario ${data.user.email} creado correctamente.` });
      router.refresh();
    } catch (err: any) {
      setFeedback({ text: err.message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleChange(userId: string, newRole: StaffRole) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No fue posible actualizar el rol.');

      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u)));
      setFeedback({ text: 'Rol actualizado correctamente.' });
      router.refresh();
    } catch (err: any) {
      setFeedback({ text: err.message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteUser(userId: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No fue posible eliminar el usuario.');

      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setConfirmDeleteId(null);
      setFeedback({ text: 'Usuario eliminado correctamente.' });
      router.refresh();
    } catch (err: any) {
      setFeedback({ text: err.message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Referencia de roles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-[#D0090C] font-semibold text-sm">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            {ROLE_META.agency_admin.label}
          </div>
          <p className="text-xs text-[#6B7280] leading-relaxed">{ROLE_META.agency_admin.desc}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-[#166534] font-semibold text-sm">
            <Stethoscope className="w-4 h-4" aria-hidden="true" />
            {ROLE_META.client_operator.label}
          </div>
          <p className="text-xs text-[#6B7280] leading-relaxed">{ROLE_META.client_operator.desc}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-slate-700 font-semibold text-sm">
            <Eye className="w-4 h-4" aria-hidden="true" />
            {ROLE_META.client_viewer.label}
          </div>
          <p className="text-xs text-[#6B7280] leading-relaxed">{ROLE_META.client_viewer.desc}</p>
        </div>
      </div>

      {/* Formulario crear usuario */}
      <form
        onSubmit={handleCreateUser}
        className="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-4"
      >
        <h2 className="text-sm font-bold text-[#222222] flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#D0090C]" aria-hidden="true" />
          Crear nuevo usuario
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="u-name" className="block text-xs font-semibold text-[#222222] mb-1">
              Nombre completo *
            </label>
            <input
              id="u-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ej. Q.F. María González"
              className="w-full h-11 px-3 rounded-lg border border-[#E5E7EB] text-sm text-[#222222]"
            />
          </div>

          <div>
            <label htmlFor="u-email" className="block text-xs font-semibold text-[#222222] mb-1">
              Correo electrónico *
            </label>
            <input
              id="u-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="qf@drchase.cl"
              className="w-full h-11 px-3 rounded-lg border border-[#E5E7EB] text-sm text-[#222222]"
            />
          </div>

          <div>
            <label htmlFor="u-pass" className="block text-xs font-semibold text-[#222222] mb-1">
              Contraseña temporal (mín. 8) *
            </label>
            <input
              id="u-pass"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-11 px-3 rounded-lg border border-[#E5E7EB] text-sm text-[#222222]"
            />
          </div>

          <div>
            <label htmlFor="u-role" className="block text-xs font-semibold text-[#222222] mb-1">
              Rol *
            </label>
            <select
              id="u-role"
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="w-full h-11 px-3 rounded-lg border border-[#E5E7EB] text-sm text-[#222222] bg-white"
            >
              <option value="client_operator">Químico Farmacéutico / Operador</option>
              <option value="agency_admin">Admin Farmacia</option>
              <option value="client_viewer">Solo Lectura</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="submit"
            disabled={busy}
            className="h-11 px-5 rounded-lg bg-[#D0090C] hover:bg-[#B0070A] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Guardando...' : 'Crear usuario'}
          </button>

          {feedback && (
            <div
              role={feedback.isError ? 'alert' : 'status'}
              aria-live="polite"
              className={`px-3 py-2 rounded-lg text-xs font-semibold border ${
                feedback.isError
                  ? 'bg-[#FEF2F2] text-[#D0090C] border-red-200'
                  : 'bg-[#ECFDF5] text-[#166534] border-green-200'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      </form>

      {/* Lista de usuarios */}
      <div className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <h2 className="font-semibold text-[#222222] text-sm">Equipo Registrado</h2>
          <span className="text-xs text-[#6B7280]">{users.length} usuarios</span>
        </div>

        <div className="divide-y divide-slate-100">
          {users.map((u) => {
            const isSelf = u.id === currentUserId;
            const meta = ROLE_META[u.role] || ROLE_META.client_viewer;

            return (
              <div
                key={u.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-[#222222]">
                      {u.full_name || 'Sin nombre'}
                    </span>
                    {isSelf && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                        Tú
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badge}`}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="text-xs text-[#6B7280] font-mono mt-0.5 truncate">{u.email}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <label htmlFor={`role-${u.id}`} className="sr-only">
                    Cambiar rol de {u.email}
                  </label>
                  <select
                    id={`role-${u.id}`}
                    disabled={busy || isSelf}
                    value={u.role}
                    onChange={(e) => handleRoleChange(u.id, e.target.value as StaffRole)}
                    className="h-10 px-2.5 rounded-lg border border-[#E5E7EB] text-xs font-medium text-[#222222] bg-white disabled:opacity-50"
                  >
                    <option value="agency_admin">Admin Farmacia</option>
                    <option value="client_operator">Químico Farmacéutico / Operador</option>
                    <option value="client_viewer">Solo Lectura</option>
                  </select>

                  {!isSelf && (
                    confirmDeleteId === u.id ? (
                      <div className="inline-flex items-center gap-1.5 bg-[#FEF2F2] border border-red-200 rounded-lg px-2 py-1 text-xs">
                        <span className="font-semibold text-[#D0090C]">¿Eliminar?</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteUser(u.id)}
                          className="px-2 py-1 rounded bg-[#D0090C] hover:bg-[#B0070A] text-white font-semibold cursor-pointer"
                        >
                          Sí, borrar
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded bg-white border border-[#E5E7EB] text-[#222222] font-semibold cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(u.id)}
                        aria-label={`Eliminar usuario ${u.email}`}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#FEF2F2] hover:border-red-200 hover:text-[#D0090C] text-[#6B7280] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
