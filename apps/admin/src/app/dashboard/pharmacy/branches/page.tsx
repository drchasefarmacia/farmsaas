import { createClient } from '@/lib/supabase/server';
import { Store, ShieldCheck, MapPin, RefreshCw, CheckCircle2 } from 'lucide-react';

export const revalidate = 0;

export default async function PharmacyBranchesPage() {
  const supabase = await createClient();
  const { data: branches } = await supabase
    .from('pharmacy_branches')
    .select('*')
    .order('code', { ascending: true });

  const list = branches || [];
  const controlFarmaConfigured = Boolean(
    process.env.CONTROLFARMA_API_URL && process.env.CONTROLFARMA_API_KEY
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Store className="w-7 h-7 text-emerald-600" />
            Sucursales Autorizadas & ControlFarma
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Cada sucursal cuenta con autorización ISP independiente, Director Técnico y stock sincronizado con ControlFarma (RM 2271).
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border bg-white text-xs font-semibold">
          <RefreshCw className="w-4 h-4 text-emerald-600" />
          <span>
            ERP ControlFarma:{' '}
            <strong className={controlFarmaConfigured ? 'text-emerald-700' : 'text-amber-700'}>
              {controlFarmaConfigured ? 'Conectado' : 'Modo Sandbox (pendiente API)'}
            </strong>
          </span>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Store className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="font-semibold text-slate-800">Aún no se han cargado las 3 sucursales</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Ejecuta la migración <code className="font-mono">004_pharmacy_isp_schema.sql</code> en Supabase y registra las 3 sucursales con su Resolución Sanitaria, Director Técnico, coordenadas Google Maps y convenio CENABAST.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {list.map((b: any) => (
            <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                    {b.code}
                  </span>
                  <h2 className="text-base font-bold text-slate-900 mt-1">{b.name}</h2>
                </div>
                {b.has_cenabast_agreement && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                    CENABAST
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-600 space-y-1.5">
                <p className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {b.address}, {b.commune}
                </p>
                <p>
                  <strong>Director Técnico:</strong> {b.technical_director_name} ({b.technical_director_rut})
                </p>
                <p>
                  <strong>Res. Sanitaria:</strong> {b.sanitary_resolution_number}
                </p>
                <p className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <strong>Res. Ecommerce ISP:</strong>{' '}
                  {b.isp_ecommerce_resolution_number || 'En trámite'}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>Despacho máx.: {b.max_dispatch_hours}h</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Activa
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
