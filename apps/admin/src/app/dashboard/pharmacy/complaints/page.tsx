import { createClient } from '@/lib/supabase/server';
import { MessageSquareWarning, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { ComplaintsManager, type ComplaintRecord } from './complaints-manager';

export const revalidate = 0;

export default async function PharmacyComplaintsPage() {
  const supabase = await createClient();
  const { data: complaints } = await supabase
    .from('pharmacy_complaints')
    .select('*, pharmacy_branches(code, name)')
    .order('created_at', { ascending: false })
    .limit(100);

  const list = (complaints || []) as ComplaintRecord[];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <MessageSquareWarning className="w-7 h-7 text-[#D0090C]" />
            Libro de Reclamos Electrónico (ISP)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestión bajo responsabilidad del Director Técnico. Al cerrar un reclamo se publica la respuesta anonimizada en Shopify (RM 2271).
          </p>
        </div>

        <Link
          href="/api/pharmacy/complaints/public"
          target="_blank"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          API Vista Pública Anonimizada
        </Link>
      </div>

      <ComplaintsManager initialComplaints={list} />
    </div>
  );
}
