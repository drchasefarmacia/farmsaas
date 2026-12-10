import { createClient } from '@/lib/supabase/server';
import { FileCode2, Download, FileText } from 'lucide-react';
import Link from 'next/link';

export const revalidate = 0;

export default async function IspDocumentsPage() {
  const supabase = await createClient();
  const { data: docs } = await supabase
    .from('isp_compliance_documents')
    .select('*, pharmacy_branches(code, name)')
    .order('created_at', { ascending: false });

  const list = docs || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileCode2 className="w-7 h-7 text-indigo-600" />
            Carpeta Documental ISP (Anexos 1–4) & Exportación XML
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Procedimientos, convenios de calidad, declaración de cobertura, certificaciones térmicas, calibraciones vigentes e interoperabilidad XML con el ISP (Sección II.8).
          </p>
        </div>

        <Link
          href="/api/pharmacy/isp-xml"
          target="_blank"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shadow-sm"
        >
          <Download className="w-4 h-4" />
          Exportar Reporte XML ISP
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900 text-sm">Documentos Controlados por Sucursal</h2>
          <span className="text-xs text-slate-500">{list.length} documentos</span>
        </div>

        {list.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Sin documentos cargados</p>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              Carga aquí por cada sucursal: Política de Transporte / Convenio de Calidad (Anexo 1), Procedimiento de Despacho (Anexo 2), Protocolos e Informes Térmicos (Anexos 3–4), Certificados de Calibración y Cartas de Desabastecimiento.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {list.map((d: any) => (
              <div key={d.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-slate-900">
                    [{d.doc_code} v{d.version}] {d.title}
                  </p>
                  <p className="text-slate-500">
                    {d.pharmacy_branches?.name || 'Sucursal'} · Aprobado por DT: {d.approved_by_dt_name}
                    {d.valid_until ? ` · Vigencia hasta: ${d.valid_until}` : ''}
                  </p>
                </div>
                <a
                  href={d.file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-600 font-semibold hover:underline"
                >
                  Ver PDF
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
