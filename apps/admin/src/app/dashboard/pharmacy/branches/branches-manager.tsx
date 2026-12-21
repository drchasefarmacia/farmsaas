'use client';

import { useEffect, useState } from 'react';
import { Store, ShieldCheck, MapPin, CheckCircle2, Pencil, Plus, X, Save } from 'lucide-react';

export interface BranchRecord {
  id: string;
  code: string;
  name: string;
  address: string;
  commune: string;
  region: string;
  phone: string;
  email: string;
  whatsapp_consultas?: string | null;
  sanitary_resolution_number: string;
  isp_ecommerce_resolution_number?: string | null;
  technical_director_name: string;
  technical_director_rut: string;
  has_cenabast_agreement: boolean;
  max_dispatch_hours: number;
  lat?: number | null;
  lng?: number | null;
  is_active: boolean;
}

const EMPTY_FORM = {
  code: '',
  name: '',
  address: '',
  commune: '',
  region: '',
  phone: '+56 9 0000 0000',
  email: 'contacto@farmaciasdrchase.cl',
  whatsapp_consultas: '',
  sanitary_resolution_number: '',
  isp_ecommerce_resolution_number: '',
  technical_director_name: '',
  technical_director_rut: '',
  has_cenabast_agreement: true,
  max_dispatch_hours: 24,
  lat: '',
  lng: '',
  is_active: true,
};

export function BranchesManager({ initialBranches }: { initialBranches: BranchRecord[] }) {
  const [branches, setBranches] = useState<BranchRecord[]>(initialBranches);
  const [editing, setEditing] = useState<BranchRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<any>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing && !creating) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [editing, creating]);

  function openEdit(b: BranchRecord) {
    setError(null);
    setCreating(false);
    setEditing(b);
    setForm({
      code: b.code,
      name: b.name,
      address: b.address,
      commune: b.commune,
      region: b.region,
      phone: b.phone || '',
      email: b.email || '',
      whatsapp_consultas: b.whatsapp_consultas || '',
      sanitary_resolution_number: b.sanitary_resolution_number || '',
      isp_ecommerce_resolution_number: b.isp_ecommerce_resolution_number || '',
      technical_director_name: b.technical_director_name || '',
      technical_director_rut: b.technical_director_rut || '',
      has_cenabast_agreement: Boolean(b.has_cenabast_agreement),
      max_dispatch_hours: b.max_dispatch_hours || 24,
      lat: b.lat ?? '',
      lng: b.lng ?? '',
      is_active: Boolean(b.is_active),
    });
  }

  function openCreate() {
    setError(null);
    setEditing(null);
    setCreating(true);
    setForm({ ...EMPTY_FORM, code: `SUC-0${branches.length + 1}` });
  }

  function closeModal() {
    setEditing(null);
    setCreating(false);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editing ? `/api/pharmacy/branches/${editing.id}` : '/api/pharmacy/branches';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar la sucursal.');

      if (editing) {
        setBranches((prev) => prev.map((b) => (b.id === editing.id ? data.branch : b)));
      } else {
        setBranches((prev) => [...prev, data.branch].sort((a, b) => a.code.localeCompare(b.code)));
      }
      closeModal();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D0090C] text-white text-xs font-semibold hover:bg-[#A80709]"
        >
          <Plus className="w-4 h-4" />
          Nueva sucursal
        </button>
      </div>

      {branches.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Store className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="font-semibold text-slate-800">Aún no hay sucursales registradas</p>
          <p className="text-xs text-slate-500">Usa el botón &ldquo;Nueva sucursal&rdquo; para cargar cada local autorizado.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {branches.map((b) => (
            <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono font-bold text-[#D0090C] bg-[#FEF2F2] px-2 py-0.5 rounded">
                    {b.code}
                  </span>
                  <h2 className="text-base font-bold text-slate-900 mt-1">{b.name}</h2>
                </div>
                {b.has_cenabast_agreement && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    CENABAST
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-600 space-y-1.5">
                <p className="flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#D0090C] mt-0.5 shrink-0" />
                  <span>{b.address}, {b.commune} · {b.region}</span>
                </p>
                <p><strong>Director Técnico:</strong> {b.technical_director_name} ({b.technical_director_rut})</p>
                <p><strong>Res. Sanitaria:</strong> {b.sanitary_resolution_number}</p>
                <p className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#166534]" />
                  <span><strong>Res. Ecommerce ISP:</strong> {b.isp_ecommerce_resolution_number || 'En trámite'}</span>
                </p>
                <p><strong>Teléfono:</strong> {b.phone}</p>
                <p><strong>WhatsApp consultas:</strong> {b.whatsapp_consultas || 'No definido'}</p>
              </div>

              <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span className={`inline-flex items-center gap-1 font-semibold ${b.is_active ? 'text-[#166534]' : 'text-slate-400'}`}>
                  <CheckCircle2 className="w-3.5 h-3.5" /> {b.is_active ? 'Activa' : 'Inactiva'} · {b.max_dispatch_hours}h
                </span>
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D0090C] text-[#D0090C] font-semibold hover:bg-[#FEF2F2]"
                >
                  <Pencil className="w-3 h-3" /> Editar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(editing || creating) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="branch-modal-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E5E7EB] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 id="branch-modal-title" className="text-lg font-bold text-[#222222]">
                {editing ? `Editar sucursal ${editing.code}` : 'Nueva sucursal autorizada'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Cerrar modal"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:text-[#222222] hover:bg-[#F7F8FA]"
              >
                <X aria-hidden="true" className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div role="alert" aria-live="assertive" className="p-3 rounded-lg bg-[#FEF2F2] border border-red-200 text-xs text-[#D0090C]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {!editing && (
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Código *</span>
                  <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
                </label>
              )}
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Nombre *</span>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-slate-700">Dirección *</span>
                <input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Comuna *</span>
                <input required value={form.commune} onChange={(e) => setForm({ ...form, commune: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Región *</span>
                <input required value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Teléfono</span>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Correo sucursal</span>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">WhatsApp (solo consultas)</span>
                <input value={form.whatsapp_consultas} onChange={(e) => setForm({ ...form, whatsapp_consultas: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Despacho máx. (horas)</span>
                <input type="number" min={1} value={form.max_dispatch_hours} onChange={(e) => setForm({ ...form, max_dispatch_hours: Number(e.target.value) })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Director Técnico (Nombre)</span>
                <input value={form.technical_director_name} onChange={(e) => setForm({ ...form, technical_director_name: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Director Técnico (RUT)</span>
                <input value={form.technical_director_rut} onChange={(e) => setForm({ ...form, technical_director_rut: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Resolución Sanitaria</span>
                <input value={form.sanitary_resolution_number} onChange={(e) => setForm({ ...form, sanitary_resolution_number: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Resolución Ecommerce ISP</span>
                <input value={form.isp_ecommerce_resolution_number} onChange={(e) => setForm({ ...form, isp_ecommerce_resolution_number: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Latitud (Google Maps)</span>
                <input type="number" step="any" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Longitud (Google Maps)</span>
                <input type="number" step="any" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
              </label>

              <div className="sm:col-span-2 flex flex-wrap gap-6 pt-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.has_cenabast_agreement} onChange={(e) => setForm({ ...form, has_cenabast_agreement: e.target.checked })} className="accent-[#D0090C]" />
                  <span>Convenio CENABAST vigente</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="accent-[#D0090C]" />
                  <span>Sucursal activa</span>
                </label>
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-4 border-t">
                <button type="button" onClick={closeModal} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D0090C] text-white font-semibold hover:bg-[#A80709] disabled:opacity-60">
                  <Save className="w-4 h-4" />
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
