'use client';

import { useState } from 'react';
import { Truck, AlertTriangle, CheckCircle2, Plus, Printer } from 'lucide-react';

export interface TempLogRecord {
  id: string;
  order_id: string;
  branch_id: string;
  checkpoint: string;
  temperature_c: number;
  humidity_pct: number;
  device_serial: string;
  within_approved_range: boolean;
  recorded_at: string;
  recipient_full_name?: string | null;
  recipient_rut?: string | null;
  recipient_is_adult?: boolean | null;
  incident_type?: string | null;
  incident_notes?: string | null;
  pharmacy_branches?: { code: string; name: string } | null;
  pharmacy_orders?: { order_number: string; buyer_full_name: string } | null;
}

export interface DispatchOrderOption {
  id: string;
  order_number: string;
  branch_id: string;
  buyer_full_name: string;
  buyer_rut: string;
  buyer_phone: string;
  delivery_address?: string | null;
  delivery_commune?: string | null;
  delivery_type: string;
  requires_cold_chain: boolean;
  status: string;
}

export interface DispatchBranchOption {
  id: string;
  code: string;
  name: string;
  address: string;
  commune: string;
}

const CHECKPOINT_LABEL: Record<string, string> = {
  departure_pharmacy: 'Salida de sucursal',
  in_transit: 'En tránsito',
  delivery_patient: 'Entrega al paciente',
};

function escHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function DispatchManager({
  initialLogs,
  orders,
  branches,
}: {
  initialLogs: TempLogRecord[];
  orders: DispatchOrderOption[];
  branches: DispatchBranchOption[];
}) {
  const [logs, setLogs] = useState<TempLogRecord[]>(initialLogs);
  const [orderId, setOrderId] = useState(orders[0]?.id || '');
  const [branchId, setBranchId] = useState(orders[0]?.branch_id || branches[0]?.id || '');
  const [checkpoint, setCheckpoint] = useState('departure_pharmacy');
  const [storageCondition, setStorageCondition] = useState('ambient_15_25');
  const [tempC, setTempC] = useState('20.0');
  const [humidityPct, setHumidityPct] = useState('50');
  const [deviceSerial, setDeviceSerial] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientRut, setRecipientRut] = useState('');
  const [recipientAdult, setRecipientAdult] = useState(true);
  const [incidentType, setIncidentType] = useState('none');
  const [incidentNotes, setIncidentNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedOrder = orders.find((o) => o.id === orderId);
  const selectedBranch = branches.find((b) => b.id === (selectedOrder?.branch_id || branchId));
  const excursions = logs.filter((l) => !l.within_approved_range).length;

  function handleOrderChange(id: string) {
    setOrderId(id);
    const o = orders.find((item) => item.id === id);
    if (o) {
      setBranchId(o.branch_id);
      setStorageCondition(o.requires_cold_chain ? 'cold_2_8' : 'ambient_15_25');
      setTempC(o.requires_cold_chain ? '4.5' : '20.0');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/pharmacy/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: orderId,
          branch_id: branchId,
          checkpoint,
          storage_condition: storageCondition,
          temperature_c: Number(tempC),
          humidity_pct: Number(humidityPct),
          device_serial: deviceSerial,
          recipient_full_name: recipientName,
          recipient_rut: recipientRut,
          recipient_is_adult: recipientAdult,
          delivery_conforme: incidentType === 'none',
          incident_type: incidentType,
          incident_notes: incidentNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar el registro térmico.');

      setLogs((prev) => [data.log, ...prev]);
      setFeedback({
        type: 'ok',
        text: data.withinRange
          ? 'Registro térmico guardado: temperatura dentro de rango aprobado.'
          : 'Registro guardado con ALERTA DE EXCURSIÓN térmica fuera de rango.',
      });
      setDeviceSerial('');
      setIncidentNotes('');
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  function printConfidentialLabel() {
    if (!selectedOrder) return;
    const win = window.open('', '_blank', 'width=520,height=640');
    if (!win) {
      setFeedback({
        type: 'err',
        text: 'Tu navegador bloqueó la ventana de impresión. Permite ventanas emergentes para este sitio e inténtalo nuevamente.',
      });
      return;
    }
    const coldBadge = selectedOrder.requires_cold_chain
      ? '<div style="background:#EFF6FF;border:2px solid #1D4ED8;color:#1E3A8A;padding:8px;font-weight:800;text-align:center;margin:10px 0;">CADENA DE FRÍO · MANTENER ENTRE 2 °C Y 8 °C</div>'
      : '<div style="background:#F7F8FA;border:1px solid #E5E7EB;color:#222;padding:6px;font-weight:700;text-align:center;margin:10px 0;">TEMPERATURA AMBIENTE · 15 °C A 25 °C</div>';

    // Art. 87° N: La etiqueta externa NUNCA debe mostrar el nombre del medicamento
    win.document.write(`<!doctype html>
      <html><head><title>Etiqueta ${escHtml(selectedOrder.order_number)}</title>
      <style>body{font-family:Inter,Arial,sans-serif;padding:20px;color:#222;} .box{border:2px solid #222;padding:16px;border-radius:8px;max-width:440px;margin:0 auto;} h1{font-size:18px;margin:0 0 4px;color:#D0090C;} p{margin:4px 0;font-size:13px;} .meta{border-top:1px dashed #999;margin-top:10px;padding-top:10px;} .warn{margin-top:12px;font-size:11px;background:#FEF2F2;border:1px solid #FECACA;padding:8px;color:#991B1B;}</style>
      </head><body>
      <div class="box">
        <h1>FARMACIAS DR. CHASE</h1>
        <p style="font-size:11px;color:#666;">ETIQUETA ELECTRÓNICA CONFIDENCIAL · ART. 87° N (D.S. 466)</p>
        <div class="meta">
          <p><strong>Orden N°:</strong> ${escHtml(selectedOrder.order_number)}</p>
          <p><strong>Origen:</strong> ${escHtml(selectedBranch?.name || 'Sucursal')} (${escHtml(selectedBranch?.address || '')})</p>
          <p><strong>Modalidad:</strong> ${escHtml(selectedOrder.delivery_type === 'pickup' ? 'Retiro en sucursal' : 'Despacho a domicilio')}</p>
        </div>
        <div class="meta">
          <p><strong>Destinatario:</strong> ${escHtml(selectedOrder.buyer_full_name)}</p>
          <p><strong>RUT:</strong> ${escHtml(selectedOrder.buyer_rut)}</p>
          <p><strong>Teléfono:</strong> ${escHtml(selectedOrder.buyer_phone)}</p>
          ${selectedOrder.delivery_address ? `<p><strong>Dirección:</strong> ${escHtml(selectedOrder.delivery_address)}, ${escHtml(selectedOrder.delivery_commune || '')}</p>` : ''}
        </div>
        ${coldBadge}
        <div class="warn">
          <strong>CONTENIDO FARMACÉUTICO CONFIDENCIAL.</strong> No exhibe detalle de medicamentos. Entregar únicamente a persona <strong>mayor de 18 años</strong> previa verificación de cédula de identidad.
        </div>
      </div>
      <script>window.onload=function(){window.print();}</script>
      </body></html>`);
    win.document.close();
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Registros Térmicos</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">{logs.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Rangos Normativos</span>
          <p className="text-sm font-bold text-slate-900 mt-2">Ambiente: 15–25 °C · Frío: 2–8 °C</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-[#FEF2F2] p-4">
          <span className="text-[11px] font-semibold text-[#D0090C] uppercase">Excursiones Detectadas</span>
          <p className="text-2xl font-bold text-[#D0090C] mt-1">{excursions}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-slate-900 text-sm">Nuevo control térmico / despacho</h2>
          <button
            type="button"
            disabled={!selectedOrder}
            onClick={printConfidentialLabel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D0090C] text-[#D0090C] text-xs font-semibold hover:bg-[#FEF2F2] disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir etiqueta confidencial
          </button>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'err' ? 'alert' : 'status'}
            aria-live="polite"
            className={`p-3 rounded-lg text-xs border ${feedback.type === 'ok' ? 'bg-[#ECFDF5] border-green-200 text-[#166534]' : 'bg-[#FEF2F2] border-red-200 text-[#D0090C]'}`}
          >
            {feedback.text}
          </div>
        )}

        {orders.length === 0 ? (
          <p className="text-xs text-[#6B7280]">Aún no hay pedidos registrados para asociar a un despacho. Cuando ingrese una receta o pedido, aparecerá aquí.</p>
        ) : (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Pedido *</span>
              <select required value={orderId} onChange={(e) => handleOrderChange(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white">
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_number} · {o.buyer_full_name} ({o.status})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Punto de control *</span>
              <select value={checkpoint} onChange={(e) => setCheckpoint(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white">
                <option value="departure_pharmacy">Salida de sucursal</option>
                <option value="in_transit">En tránsito</option>
                <option value="delivery_patient">Entrega al paciente</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Condición de almacenamiento *</span>
              <select value={storageCondition} onChange={(e) => setStorageCondition(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white">
                <option value="ambient_15_25">Ambiente (15–25 °C)</option>
                <option value="cold_2_8">Cadena de frío (2–8 °C)</option>
                <option value="frozen">Congelado (≤ -15 °C)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Temperatura (°C) *</span>
              <input type="number" step="0.1" required value={tempC} onChange={(e) => setTempC(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Humedad relativa (%) *</span>
              <input type="number" step="0.1" required value={humidityPct} onChange={(e) => setHumidityPct(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Serie termohigrómetro / datalogger *</span>
              <input required value={deviceSerial} onChange={(e) => setDeviceSerial(e.target.value)} placeholder="Ej. TH-2026-001" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            </label>

            {checkpoint === 'delivery_patient' && (
              <>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Nombre de quien recibe</span>
                  <input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300" />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">RUT de quien recibe</span>
                  <input value={recipientRut} onChange={(e) => setRecipientRut(e.target.value)} placeholder="12.345.678-9" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
                </label>
                <label className="inline-flex items-center gap-2 pt-5 cursor-pointer">
                  <input type="checkbox" checked={recipientAdult} onChange={(e) => setRecipientAdult(e.target.checked)} className="accent-[#D0090C]" />
                  <span>Verificada identidad y mayoría de edad</span>
                </label>
              </>
            )}

            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Incidencia</span>
              <select value={incidentType} onChange={(e) => setIncidentType(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white">
                <option value="none">Sin incidencias</option>
                <option value="temp_excursion">Excursión de temperatura</option>
                <option value="wrong_address">Dirección incorrecta</option>
                <option value="no_recipient">Sin receptor en domicilio</option>
                <option value="route_delay">Retraso en ruta</option>
                <option value="dispatch_error">Error de despacho</option>
                <option value="product_damage">Daño en envase</option>
              </select>
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Observaciones</span>
              <input value={incidentNotes} onChange={(e) => setIncidentNotes(e.target.value)} placeholder="Opcional" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            </label>

            <div className="sm:col-span-3 flex justify-end pt-2">
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D0090C] text-white font-semibold hover:bg-[#A80709] disabled:opacity-60">
                <Plus className="w-4 h-4" />
                {saving ? 'Registrando...' : 'Guardar registro térmico'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900 text-sm">Bitácora de Temperatura y Entregas</h2>
          <span className="text-xs text-slate-500">{logs.length} registros</span>
        </div>

        {logs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Truck className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Sin despachos registrados todavía</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.map((l) => (
              <div key={l.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1 min-w-0">
                  <p className="font-semibold text-slate-800">
                    {l.pharmacy_orders?.order_number || l.order_id.slice(0, 8)} · {CHECKPOINT_LABEL[l.checkpoint] || l.checkpoint} · {l.temperature_c} °C / {l.humidity_pct}% HR
                  </p>
                  <p className="text-slate-500">
                    Equipo: {l.device_serial} · {l.pharmacy_branches?.name || 'Sucursal'}
                    {l.recipient_full_name ? ` · Recibió: ${l.recipient_full_name} (${l.recipient_rut || ''})` : ''}
                  </p>
                </div>
                {l.within_approved_range ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#166534] font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> En rango
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF2F2] text-[#D0090C] font-semibold">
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
