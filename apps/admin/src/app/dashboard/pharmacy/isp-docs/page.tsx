import { createClient } from '@/lib/supabase/server';
import { FileCode2, Download } from 'lucide-react';
import Link from 'next/link';
import { IspDocsManager, type IspDocRecord } from './isp-docs-manager';

export const revalidate = 0;

export default async function IspDocumentsPage() {
  const supabase = await createClient();
  const [{ data: docs }, { data: branches }] = await Promise.all([
    supabase
      .from('isp_compliance_documents')
      .select('*, pharmacy_branches(code, name)')
      .order('created_at', { ascending: false }),
    supabase
      .from('pharmacy_branches')
      .select('id, code, name')
      .order('code', { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileCode2 className="w-7 h-7 text-[#D0090C]" />
            Carpeta Documental ISP (Anexos 1–4) & Exportación XML
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Repositorio privado por sucursal para procedimientos, convenios, protocolos térmicos, calibraciones e interoperabilidad XML con el ISP (Sección II.8).
          </p>
        </div>

        <Link
          href="/api/pharmacy/isp-xml"
          target="_blank"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D0090C] text-white text-xs font-semibold hover:bg-[#A80709] shadow-sm"
        >
          <Download className="w-4 h-4" />
          Exportar Reporte XML ISP
        </Link>
      </div>

      <IspDocsManager
        initialDocs={(docs || []) as IspDocRecord[]}
        branches={(branches || []) as Array<{ id: string; code: string; name: string }>}
      />
    </div>
  );
}
