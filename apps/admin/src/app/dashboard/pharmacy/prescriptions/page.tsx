import { createClient } from '@/lib/supabase/server';
import { Stethoscope, ShieldAlert, CheckCircle2, Clock, XCircle } from 'lucide-react';

export const revalidate = 0;

export default async function PrescriptionsReviewPage() {
  const supabase = await createClient();
  const { data: reviews } = await supabase
    .from('prescriptions_qf_review')
    .select('*, pharmacy_branches(code, name)')
    .order('created_at', { ascending: false })
    .limit(50);

  const list = reviews || [];
  const pending = list.filter((r: any) => r.qf_status === 'PENDIENTE').length;
  const approved = list.filter((r: any) => r.qf_status === 'APROBADA').length;
  const criterioQf = list.filter((r: any) => r.qf_status === 'APROBADA_CRITERIO_QF').length;
  const rejected = list.filter((r: any) => r.qf_status === 'RECHAZADA').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Stethoscope className="w-7 h-7 text-emerald-600" />
          Bandeja de Visación de Recetas (QF)
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Revisión profesional previa al pago para retiro en sucursal autorizada. Al aprobar, el sistema genera el link de pago (Shopify Draft Order) y registra trazabilidad por RUT (RM 2271, Sección II.4.2).
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-amber-200 p-4">
          <span className="text-[11px] font-semibold text-amber-700 uppercase">Pendientes QF</span>
          <p className="text-2xl font-bold text-amber-900 mt-1">{pending}</p>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-4">
          <span className="text-[11px] font-semibold text-emerald-700 uppercase">Aprobadas</span>
          <p className="text-2xl font-bold text-emerald-900 mt-1">{approved}</p>
        </div>
        <div className="bg-white rounded-xl border border-indigo-200 p-4">
          <span className="text-[11px] font-semibold text-indigo-700 uppercase">Criterio Q.F. (RUT)</span>
          <p className="text-2xl font-bold text-indigo-900 mt-1">{criterioQf}</p>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 p-4">
          <span className="text-[11px] font-semibold text-rose-700 uppercase">Rechazadas</span>
          <p className="text-2xl font-bold text-rose-900 mt-1">{rejected}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900 text-sm">Solicitudes Recientes de Receta</h2>
          <span className="text-xs text-slate-500">{list.length} registros</span>
        </div>

        {list.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ShieldAlert className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Sin solicitudes de receta registradas</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Cuando un paciente envíe una receta desde el formulario privado en Shopify, aparecerá aquí aislada por sucursal para visación del Químico Farmacéutico antes del pago.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {list.map((r: any) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-800">RUT: {r.buyer_rut}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {r.pharmacy_branches?.name || 'Sucursal'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                      {r.prescription_format}
                    </span>
                  </div>
                  {r.qf_notes && <p className="text-slate-500">{r.qf_notes}</p>}
                </div>

                <div className="flex items-center gap-2">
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
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
