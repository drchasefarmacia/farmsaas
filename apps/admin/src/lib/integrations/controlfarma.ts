/**
 * Adaptador desacoplado para integración con ERP ControlFarma.
 * Sujeto a documentación técnica, endpoints y credenciales provistas por el proveedor.
 */

export interface ControlFarmaStockItem {
  sku: string;
  branchCode: string; // SUC-01, SUC-02, SUC-03
  stock: number;
  priceClp: number;
  isCenabast: boolean;
  updatedAt: string;
}

export interface ControlFarmaPointsResponse {
  rut: string;
  availablePoints: number;
  programName: string;
  lastUpdated: string;
  source: 'live_api' | 'mock_sandbox';
}

export interface ControlFarmaConfig {
  baseUrl?: string;
  apiKey?: string;
  enabled: boolean;
}

function getConfig(): ControlFarmaConfig {
  const baseUrl = process.env.CONTROLFARMA_API_URL;
  const apiKey = process.env.CONTROLFARMA_API_KEY;
  return {
    baseUrl,
    apiKey,
    enabled: Boolean(baseUrl && apiKey),
  };
}

/**
 * Consulta stock y precio de un SKU en las 3 sucursales desde ControlFarma.
 */
export async function fetchBranchStockFromControlFarma(
  sku: string
): Promise<{ items: ControlFarmaStockItem[]; source: 'live_api' | 'mock_sandbox' }> {
  const cfg = getConfig();

  if (!cfg.enabled || !cfg.baseUrl || !cfg.apiKey) {
    // Modo sandbox mientras se reciben credenciales oficiales de ControlFarma
    const now = new Date().toISOString();
    return {
      source: 'mock_sandbox',
      items: [
        { sku, branchCode: 'SUC-01', stock: 12, priceClp: 4990, isCenabast: true, updatedAt: now },
        { sku, branchCode: 'SUC-02', stock: 4, priceClp: 4990, isCenabast: true, updatedAt: now },
        { sku, branchCode: 'SUC-03', stock: 0, priceClp: 5490, isCenabast: false, updatedAt: now },
      ],
    };
  }

  const res = await fetch(`${cfg.baseUrl}/v1/inventory/stock?sku=${encodeURIComponent(sku)}`, {
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`ControlFarma API error (${res.status})`);
  }

  const data = await res.json();
  return {
    source: 'live_api',
    items: (data.items || []) as ControlFarmaStockItem[],
  };
}

/**
 * Consulta puntos acumulados por RUT conforme a las reglas de ControlFarma.
 */
export async function fetchCustomerPointsByRut(
  rut: string
): Promise<ControlFarmaPointsResponse> {
  const cfg = getConfig();
  const cleanRut = rut.trim().toUpperCase();

  if (!cfg.enabled || !cfg.baseUrl || !cfg.apiKey) {
    return {
      rut: cleanRut,
      availablePoints: 0,
      programName: 'Club Farmacia (Sandbox ControlFarma)',
      lastUpdated: new Date().toISOString(),
      source: 'mock_sandbox',
    };
  }

  const res = await fetch(`${cfg.baseUrl}/v1/loyalty/points?rut=${encodeURIComponent(cleanRut)}`, {
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`ControlFarma Points API error (${res.status})`);
  }

  const data = await res.json();
  return {
    rut: cleanRut,
    availablePoints: Number(data.points ?? 0),
    programName: data.programName || 'Club Farmacia',
    lastUpdated: data.updatedAt || new Date().toISOString(),
    source: 'live_api',
  };
}
