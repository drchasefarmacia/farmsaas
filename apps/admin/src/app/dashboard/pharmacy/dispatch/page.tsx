import { createClient } from '@/lib/supabase/server';
import { ThermometerSnowflake } from 'lucide-react';
import {
  DispatchManager,
  type TempLogRecord,
  type DispatchOrderOption,
  type DispatchBranchOption,
} from './dispatch-manager';

export const revalidate = 0;

export default async function DispatchColdChainPage() {
  const supabase = await createClient();
  const [{ data: logs }, { data: orders }, { data: branches }] = await Promise.all([
    supabase
      .from('dispatch_temperature_logs')
      .select('*, pharmacy_branches(code, name), pharmacy_orders(order_number, buyer_full_name)')
      .order('recorded_at', { ascending: false })
      .limit(100),
    supabase
      .from('pharmacy_orders')
      .select('id, order_number, branch_id, buyer_full_name, buyer_rut, buyer_phone, delivery_address, delivery_commune, delivery_type, requires_cold_chain, status')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('pharmacy_branches')
      .select('id, code, name, address, commune')
      .order('code', { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ThermometerSnowflake className="w-7 h-7 text-[#D0090C]" />
          Despacho, Etiquetado y Cadena de Frío
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Control ambiental obligatorio (15–25 °C ambiente y 2–8 °C refrigerados), verificación de mayoría de edad y etiqueta electrónica confidencial (RM 2271, Cap. III y Art. 87° N).
        </p>
      </div>

      <DispatchManager
        initialLogs={(logs || []) as TempLogRecord[]}
        orders={(orders || []) as DispatchOrderOption[]}
        branches={(branches || []) as DispatchBranchOption[]}
      />
    </div>
  );
}
