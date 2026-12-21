'use client';

import { useState } from 'react';
import { FileText, Upload, ExternalLink, Trash2 } from 'lucide-react';

export interface IspDocRecord {
  id: string;
  branch_id: string;
  doc_type: string;
  doc_code: string;
  title: string;
  version: string;
  valid_from: string;
  valid_until?: string | null;
  approved_by_dt_name: string;
  file_url: string;
  pharmacy_branches?: { code: string; name: string } | null;
}

const DOC_TYPES = [
  ['politica_transporte', 'Política de Transporte (Anexo 1)'],
  ['convenio_calidad_dpa', 'Convenio de Calidad / DPA'],
  ['declaracion_cobertura', 'Declaración de Cobertura Comunal'],
  ['procedimiento_despacho', 'Procedimiento de Despacho (Anexo 2)'],
  ['protocolo_termico_ambiente', 'Protocolo Térmico Ambiente (Anexo 3)'],
  ['protocolo_termico_frio', 'Protocolo Térmico Frío (Anexo 4)'],
  ['certificado_calibracion', 'Certificado de Calibración'],
  ['carta_desabastecimiento', 'Carta de Desabastecimiento'],
  ['resolucion_isp', 'Resolución Sanitaria / ISP'],
];

export function IspDocsManager({
  initialDocs,
  branches,
}: {
  initialDocs: IspDocRecord[];
  branches: Array<{ id: string; code: string; name: string }>;
}) {
  const [docs, setDocs] = useState<IspDocRecord[]>(initialDocs);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setUploading(true);
    setFeedback(null);
    try {
      const fd = new FormData(formEl);
      const res = await fetch('/api/pharmacy/isp-docs', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo subir el documento.');
      setDocs((prev) => [data.document, ...prev]);
      formEl.reset();
      setFeedback({ type: 'ok', text: 'Documento cargado en el repositorio privado ISP.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setUploading(false);
    }
  }

  async function openDocument(id: string) {
    try {
      const res = await fetch(`/api/pharmacy/isp-docs/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo abrir el documento.');
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  }

  async function deleteDocument(id: string) {
    try {
      const res = await fetch(`/api/pharmacy/isp-docs/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo eliminar.');
      setDocs((prev) => prev.filter((d) => d.id !== id));
      setConfirmDeleteId(null);
      setFeedback({ type: 'ok', text: 'Documento eliminado de la carpeta ISP.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="font-bold text-slate-900 text-sm">Subir documento controlado (PDF / JPG / PNG)</h2>

        {feedback && (
          <div
            role={feedback.type === 'err' ? 'alert' : 'status'}
            aria-live="polite"
            className={`p-3 rounded-lg text-xs border ${feedback.type === 'ok' ? 'bg-[#ECFDF5] border-green-200 text-[#166534]' : 'bg-[#FEF2F2] border-red-200 text-[#D0090C]'}`}
          >
            {feedback.text}
          </div>
        )}

        <form onSubmit={handleUpload} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Sucursal *</span>
            <select name="branch_id" required className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white">
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.code} · {b.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Tipo de documento *</span>
            <select name="doc_type" required className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white">
              {DOC_TYPES.map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Código interno *</span>
            <input name="doc_code" required placeholder="Ej. POE-DESP-01" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-slate-700">Título del documento *</span>
            <input name="title" required placeholder="Ej. Procedimiento de Despacho y Cadena de Frío" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Versión *</span>
            <input name="version" required defaultValue="1.0" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Vigente desde *</span>
            <input name="valid_from" type="date" required className="w-full h-10 px-3 rounded-lg border border-slate-300" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Vigente hasta (opcional)</span>
            <input name="valid_until" type="date" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700">Aprobado por DT *</span>
            <input name="approved_by_dt_name" required placeholder="Nombre Director Técnico" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-slate-700">Archivo (máx. 20 MB) *</span>
            <input name="file" type="file" required accept=".pdf,image/jpeg,image/png" className="w-full h-10 px-3 py-1.5 rounded-lg border border-dashed border-[#D0090C] bg-[#FEF2F2]" />
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={uploading} className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D0090C] text-white font-semibold hover:bg-[#A80709] disabled:opacity-60">
              <Upload className="w-4 h-4" />
              {uploading ? 'Subiendo...' : 'Subir documento'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900 text-sm">Documentos Controlados por Sucursal</h2>
          <span className="text-xs text-slate-500">{docs.length} documentos</span>
        </div>

        {docs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Sin documentos cargados</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {docs.map((d) => (
              <div key={d.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[#222222] break-words">
                    [{d.doc_code} v{d.version}] {d.title}
                  </p>
                  <p className="text-[#6B7280] mt-0.5">
                    {d.pharmacy_branches?.name || 'Sucursal'} · Aprobado por DT: {d.approved_by_dt_name}
                    {d.valid_until ? ` · Vigencia hasta: ${d.valid_until}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openDocument(d.id)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-[#E5E7EB] text-[#222222] font-semibold hover:bg-[#F7F8FA]"
                  >
                    <ExternalLink aria-hidden="true" className="w-3.5 h-3.5" /> Ver
                  </button>
                  {confirmDeleteId === d.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => deleteDocument(d.id)}
                        className="min-h-[44px] px-3 rounded-lg bg-[#D0090C] text-white font-semibold hover:bg-[#A80709]"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] text-[#6B7280] font-semibold"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(d.id)}
                      aria-label={`Eliminar documento ${d.title}`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-red-200 text-[#D0090C] font-semibold hover:bg-[#FEF2F2]"
                    >
                      <Trash2 aria-hidden="true" className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
