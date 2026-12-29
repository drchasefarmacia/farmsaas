'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  XCircle,
  Eye,
  ShieldCheck,
  ExternalLink,
  AlertTriangle,
  Trash2,
  X,
} from 'lucide-react';

interface PrescriptionReviewItem {
  id: string;
  buyer_rut: string;
  prescription_format: string;
  qf_status: string;
  qf_notes?: string | null;
  encrypted_file_path?: string | null;
  created_at: string;
  pharmacy_branches?: { code: string; name: string } | null;
  pharmacy_orders?: { total_clp?: number | null } | null;
}

interface QfReviewListProps {
  reviews: PrescriptionReviewItem[];
  criterioCountByRut: Record<string, number>;
}

export function QfReviewList({ reviews, criterioCountByRut }: QfReviewListProps) {
  const router = useRouter();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [priceClp, setPriceClp] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewModal, setPreviewModal] = useState<{
    rut: string;
    branch: string;
    url: string;
    isPdf: boolean;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    id: string;
    message: string;
    invoiceUrl?: string;
    isError?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!previewModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [previewModal]);

  async function handleViewPrescription(r: PrescriptionReviewItem) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/pharmacy/prescriptions/${r.id}/review`);
      const text = await res.text();
      let data: any = {};
      try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text || `Error HTTP ${res.status}` }; }
      if (!res.ok) throw new Error(data.error || `No fue posible abrir la receta (HTTP ${res.status}).`);
      const isPdf =
        r.prescription_format === 'electronica' ||
        /\.pdf(\?|$)/i.test(r.encrypted_file_path || '');
      setPreviewModal({
        rut: r.buyer_rut,
        branch: r.pharmacy_branches?.name || 'Sucursal',
        url: data.signedUrl,
        isPdf,
      });
    } catch (err: any) {
      setFeedback({ id: r.id, message: err.message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/pharmacy/prescriptions/${id}`, {
        method: 'DELETE',
      });
      const text = await res.text();
      let data: any = {};
      try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text || `Error HTTP ${res.status}` }; }
      if (!res.ok) throw new Error(data.error || `No fue posible eliminar la receta (HTTP ${res.status}).`);
      setConfirmDeleteId(null);
      if (activeId === id) setActiveId(null);
      router.refresh();
    } catch (err: any) {
      setFeedback({ id, message: err.message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleDecision(
    id: string,
    qfStatus: 'APROBADA' | 'RECHAZADA' | 'APROBADA_CRITERIO_QF'
  ) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/pharmacy/prescriptions/${id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qf_status: qfStatus,
          qf_notes: notes,
          price_clp: Number(priceClp) || 0,
        }),
      });
      const text = await res.text();
      let data: any = {};
      try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text || `Error HTTP ${res.status}` }; }
      if (!res.ok) throw new Error(data.error || `Error al registrar visación (HTTP ${res.status}).`);

      const emailInfo = data.emailSent
        ? ' Correo enviado al cliente.'
        : data.emailNote
        ? ` (Aviso correo: ${data.emailNote})`
        : ' (Correo no enviado: sin correo de cliente registrado)';

      setFeedback({
        id,
        message:
          qfStatus === 'RECHAZADA'
            ? `Solicitud rechazada y registrada.${emailInfo}`
            : `Visación ${qfStatus} registrada. Draft Order Shopify generado (${data.draftOrder?.mode || 'ok'}).${emailInfo}`,
        invoiceUrl: data.draftOrder?.invoiceUrl,
      });
      setActiveId(null);
      setNotes('');
      router.refresh();
    } catch (err: any) {
      setFeedback({ id, message: err.message, isError: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="divide-y divide-slate-100">
      {reviews.map((r) => {
        const criterioHits = criterioCountByRut[r.buyer_rut] || 0;
        const isEditing = activeId === r.id;

        return (
          <div key={r.id} className="p-5 space-y-3 text-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-slate-900">RUT: {r.buyer_rut}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                    {r.pharmacy_branches?.name || 'Sucursal'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                    {r.prescription_format}
                  </span>
                  {criterioHits > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200">
                      <AlertTriangle className="w-3 h-3" />
                      {criterioHits}x Criterio Q.F. previo
                    </span>
                  )}
                </div>
                {r.qf_notes && <p className="text-slate-600">{r.qf_notes}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {r.encrypted_file_path && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleViewPrescription(r)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Ver Receta
                  </button>
                )}

                {r.qf_status === 'PENDIENTE' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(isEditing ? null : r.id);
                      setNotes(r.qf_notes || '');
                      const orderTotal = Number(r.pharmacy_orders?.total_clp || 0);
                      setPriceClp(orderTotal > 0 ? String(Math.round(orderTotal)) : '');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Visar Receta
                  </button>
                )}

                {r.qf_status === 'APROBADA' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> APROBADA
                  </span>
                )}
                {r.qf_status === 'PENDIENTE' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-semibold">
                    <Clock className="w-3.5 h-3.5" /> PENDIENTE
                  </span>
                )}
                {r.qf_status === 'RECHAZADA' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-semibold">
                    <XCircle className="w-3.5 h-3.5" /> RECHAZADA
                  </span>
                )}
                {r.qf_status === 'APROBADA_CRITERIO_QF' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-semibold">
                    CRITERIO Q.F.
                  </span>
                )}

                {confirmDeleteId === r.id ? (
                  <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                    <span className="text-[11px] font-semibold text-rose-800">¿Eliminar?</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(r.id)}
                      className="px-2 py-1 rounded bg-[#D0090C] hover:bg-[#B0070A] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Sí, borrar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDeleteId(r.id)}
                    aria-label={`Eliminar receta de RUT ${r.buyer_rut}`}
                    title="Eliminar receta de la base de datos"
                    className="inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-[#D0090C] text-slate-500 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {isEditing && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Observación QF (obligatoria en Rechazo o Criterio Q.F.)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ej: Receta válida, dosis confirmada / Justificación tratamiento crónico / Motivo rechazo..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Monto CLP (Draft Order Shopify)
                    </label>
                    <input
                      type="number"
                      value={priceClp}
                      onChange={(e) => setPriceClp(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecision(r.id, 'APROBADA')}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Aprobar + Generar Link de Pago Shopify
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecision(r.id, 'APROBADA_CRITERIO_QF')}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Aprobar bajo Criterio Q.F.
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecision(r.id, 'RECHAZADA')}
                    className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Rechazar Solicitud
                  </button>
                </div>
              </div>
            )}

            {feedback?.id === r.id && (
              <div
                role={feedback.isError ? 'alert' : 'status'}
                aria-live="polite"
                className={`p-3 rounded-lg flex flex-wrap items-center justify-between gap-2 ${
                  feedback.isError
                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                <span>{feedback.message}</span>
                {feedback.invoiceUrl && (
                  <a
                    href={feedback.invoiceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-bold underline"
                  >
                    Abrir Link de Pago <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}
          </div>
        );
      })}

      {previewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rx-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewModal(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 id="rx-preview-title" className="text-sm font-bold text-slate-900 truncate">
                  Receta Médica — RUT {previewModal.rut}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewModal.branch} · Enlace temporal cifrado (5 min)
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewModal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  Abrir aparte
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewModal(null)}
                  aria-label="Cerrar visor de receta"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-[#D0090C] text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-50 overflow-auto flex-1 flex items-center justify-center">
              {previewModal.isPdf ? (
                <iframe
                  src={previewModal.url}
                  title={`Receta médica RUT ${previewModal.rut}`}
                  className="w-full h-[74vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={previewModal.url}
                  alt={`Receta médica digitalizada de RUT ${previewModal.rut}`}
                  className="max-h-[74vh] w-auto max-w-full rounded-lg border border-slate-200 bg-white object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
