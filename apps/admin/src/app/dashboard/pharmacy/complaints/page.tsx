import { createClient } from '@/lib/supabase/server';
import { MessageSquareWarning, ExternalLink } from 'lucide-react';
import Link from 'next/link';

export const revalidate = 0;

export default async function PharmacyComplaintsPage() {
  const supabase = await createClient();
  const { data: complaints } = await supabase
    .from('pharmacy_complaints')
    .select('*, pharmacy_branches(code, name)')
    .order('created_at', { ascending: false })
    .limit(50);

  const list = complaints || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <MessageSquareWarning className="w-7 h-7 text-amber-600" />
            Libro de Reclamos Electrónico (ISP)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestión bajo responsabilidad del Director Técnico. Los reclamos se publican de forma anonimizada en la tienda Shopify (RM 2271, Secciones I.2.5 y II.2).
          </p>
        </div>

        <Link
          href="/api/pharmacy/complaints/public"
          target="_blank"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          API Vista Pública Anonimizada
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900 text-sm">Reclamos Ingresados</h2>
          <span className="text-xs text-slate-500">{list.length} registros</span>
        </div>

        {list.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <MessageSquareWarning className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No hay reclamos registrados</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Todos los reclamos ingresados desde Shopify generan un código único, ocultan los datos personales en la vista pública y requieren cierre documentado por el Director Técnico.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {list.map((c: any) => (
              <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">{c.complaint_code}</span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-medium">
                      {c.category}
                    </span>
                    <span className="text-slate-500">{c.complainant_full_name} ({c.complainant_rut})</span>
                  </div>
                  <p className="text-slate-600">{c.description}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold self-start sm:self-center">
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
