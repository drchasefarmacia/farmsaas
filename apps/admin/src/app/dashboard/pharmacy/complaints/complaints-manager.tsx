'use client';

import { useState } from 'react';
import { MessageSquareWarning, Send, CheckCircle2, Clock } from 'lucide-react';

export interface ComplaintRecord {
  id: string;
  complaint_code: string;
  category: string;
  complainant_full_name: string;
  complainant_rut: string;
  complainant_email: string;
  complainant_phone: string;
  description: string;
  status: 'ingresado' | 'en_revision_dt' | 'resuelto';
  dt_resolution_text?: string | null;
  resolved_at?: string | null;
  created_at: string;
  pharmacy_branches?: { code: string; name: string } | null;
}

const STATUS_LABEL: Record<string, string> = {
  ingresado: 'Ingresado',
  en_revision_dt: 'En revisión DT',
  resuelto: 'Resuelto',
};

export function ComplaintsManager({ initialComplaints }: { initialComplaints: ComplaintRecord[] }) {
  const [complaints, setComplaints] = useState<ComplaintRecord[]>(initialComplaints);
  const [filter, setFilter] = useState<string>('all');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [statusDraft, setStatusDraft] = useState<'ingresado' | 'en_revision_dt' | 'resuelto'>('en_revision_dt');
  const [resolutionDraft, setResolutionDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const visible = filter === 'all' ? complaints : complaints.filter((c) => c.status === filter);

  function startManage(c: ComplaintRecord) {
    setActiveId(c.id);
    setStatusDraft(c.status === 'ingresado' ? 'en_revision_dt' : c.status);
    setResolutionDraft(c.dt_resolution_text || '');
    setFeedback(null);
  }

  async function handleSave(id: string) {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/pharmacy/complaints/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: statusDraft,
          dt_resolution_text: resolutionDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar el reclamo.');

      setComplaints((prev) => prev.map((c) => (c.id === id ? data.complaint : c)));
      setFeedback({
        type: 'ok',
        text: data.emailSent
          ? 'Reclamo actualizado y respuesta enviada al correo del reclamante.'
          : 'Reclamo actualizado correctamente en el Libro de Reclamos.',
      });
      setActiveId(null);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-xs">
        {[
          ['all', `Todos (${complaints.length})`],
          ['ingresado', `Ingresados (${complaints.filter((c) => c.status === 'ingresado').length})`],
          ['en_revision_dt', `En revisión DT (${complaints.filter((c) => c.status === 'en_revision_dt').length})`],
          ['resuelto', `Resueltos (${complaints.filter((c) => c.status === 'resuelto').length})`],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-lg border font-semibold ${
              filter === key
                ? 'bg-[#D0090C] text-white border-[#D0090C]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          aria-live="polite"
          className={`p-3 rounded-lg text-xs border ${
            feedback.type === 'ok'
              ? 'bg-[#ECFDF5] border-green-200 text-[#166534]'
              : 'bg-[#FEF2F2] border-red-200 text-[#D0090C]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {visible.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <MessageSquareWarning className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No hay reclamos en esta categoría</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visible.map((c) => {
              const isEditing = activeId === c.id;
              return (
                <div key={c.id} className="p-5 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">{c.complaint_code}</span>
                        <span className="px-2 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] font-semibold">
                          {c.category}
                        </span>
                        <span className="text-slate-500">
                          {c.complainant_full_name} ({c.complainant_rut}) · {c.complainant_email} · {c.complainant_phone}
                        </span>
                      </div>
                      <p className="text-slate-700 text-sm">{c.description}</p>
                      {c.dt_resolution_text && !isEditing && (
                        <p className="text-[#166534] bg-[#ECFDF5] border border-green-200 rounded-lg px-3 py-2 mt-2">
                          <strong>Respuesta DT:</strong> {c.dt_resolution_text}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold ${
                          c.status === 'resuelto'
                            ? 'bg-[#ECFDF5] text-[#166534]'
                            : c.status === 'en_revision_dt'
                            ? 'bg-[#FFFBEB] text-[#B45309]'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {c.status === 'resuelto' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                        {STATUS_LABEL[c.status] || c.status}
                      </span>
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => startManage(c)}
                          className="px-3 py-1.5 rounded-lg border border-[#D0090C] text-[#D0090C] font-semibold hover:bg-[#FEF2F2]"
                        >
                          {c.status === 'resuelto' ? 'Ver / Editar' : 'Gestionar DT'}
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="space-y-1">
                          <span className="font-semibold text-slate-700">Estado</span>
                          <select
                            value={statusDraft}
                            onChange={(e) => setStatusDraft(e.target.value as any)}
                            className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="ingresado">Ingresado</option>
                            <option value="en_revision_dt">En revisión DT</option>
                            <option value="resuelto">Resuelto (publica respuesta)</option>
                          </select>
                        </label>
                        <label className="space-y-1 sm:col-span-2">
                          <span className="font-semibold text-slate-700">Respuesta del Director Técnico (se muestra anonimizada en Shopify)</span>
                          <textarea
                            rows={3}
                            value={resolutionDraft}
                            onChange={(e) => setResolutionDraft(e.target.value)}
                            placeholder="Redacta la resolución técnica o acciones correctivas (sin incluir datos personales del paciente)."
                            className="w-full p-3 rounded-lg border border-slate-300 bg-white"
                          />
                        </label>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setActiveId(null)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold">
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleSave(c.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D0090C] text-white font-semibold hover:bg-[#A80709] disabled:opacity-60"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {saving ? 'Guardando...' : 'Guardar respuesta DT'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
