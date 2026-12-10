import { createClient } from '@/lib/supabase/server';
import { ThermometerSnowflake, Truck, AlertTriangle, CheckCircle2 } from 'lucide-react';

export const revalidate = 0;

export default async function DispatchColdChainPage() {
  const supabase = await createClient();
  const { data: logs } = await supabase
    .from('dispatch_temperature_logs')
    .select('*, pharmacy_branches(code, name)')
    .order('recorded_at', { ascending: false })
    .limit(50);

  const list = logs || [];
  const excursions = list.filter((l: any) => !l.within_approved_range).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ThermometerSnowflake className="w-7 h-7 text-cyan-600" />
          Despacho, Etiquetado y Cadena de Frío
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Control ambiental obligatorio a la salida de sucursal y a la entrega al paciente (15–25 °C ambiente y 2–8 °C refrigerados), verificación de mayoría de edad y empaque confidencial (RM 2271, Cap. III).
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Registros Térmicos</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">{list.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-cyan-200 p-4">
          <span className="text-[11px] font-semibold text-cyan-700 uppercase">Rangos Normativos</span>
          <p className="text-sm font-bold text-cyan-900 mt-2">Ambiente: 15–25 °C · Frío: 2–8 °C</p>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 p-4">
          <span className="text-[11px] font-semibold text-rose-700 uppercase">Excursiones Detectadas</span>
          <p className="text-2xl font-bold text-rose-900 mt-1">{excursions}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900 text-sm">Bitácora de Temperatura y Entregas</h2>
          <span className="text-xs text-slate-500">{list.length} registros</span>
        </div>

        {list.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Truck className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Sin despachos registrados todavía</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Cada despacho autorizado registra serie de termohigrómetro/datalogger, temperatura y humedad en salida y entrega, más recepción conforme por mayor de edad.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {list.map((l: any) => (
              <div key={l.id} className="p-4 flex items-center justify-between text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-slate-800">
                    {l.checkpoint} · {l.temperature_c} °C / {l.humidity_pct}% HR
                  </p>
                  <p className="text-slate-500">
                    Equipo: {l.device_serial} · {l.pharmacy_branches?.name || 'Sucursal'}
                  </p>
                </div>
                {l.within_approved_range ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> En rango
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" /> Excursión
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
