import { createClient } from '@/lib/supabase/server';
import { Store, RefreshCw } from 'lucide-react';
import { BranchesManager, type BranchRecord } from './branches-manager';

export const revalidate = 0;

export default async function PharmacyBranchesPage() {
  const supabase = await createClient();
  const { data: branches } = await supabase
    .from('pharmacy_branches')
    .select('*')
    .order('code', { ascending: true });

  const list = (branches || []) as BranchRecord[];
  const controlFarmaConfigured = Boolean(
    process.env.CONTROLFARMA_API_URL && process.env.CONTROLFARMA_API_KEY
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Store className="w-7 h-7 text-[#D0090C]" />
            Sucursales Autorizadas & ControlFarma
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Administra cada sucursal autorizada ISP, Director Técnico, resoluciones sanitarias, coordenadas y convenio CENABAST (RM 2271).
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border bg-white text-xs font-semibold">
          <RefreshCw className="w-4 h-4 text-[#D0090C]" />
          <span>
            ERP ControlFarma:{' '}
            <strong className={controlFarmaConfigured ? 'text-[#166534]' : 'text-[#B45309]'}>
              {controlFarmaConfigured ? 'Conectado' : 'Modo Sandbox (pendiente API)'}
            </strong>
          </span>
        </div>
      </div>

      <BranchesManager initialBranches={list} />
    </div>
  );
}
