/**
 * Conector Shopify Admin API (soporta Dev Dashboard Client Credentials Grant 2026
 * y token estático SHOPIFY_ADMIN_ACCESS_TOKEN como fallback).
 */

export interface DraftOrderRequest {
  customerEmail: string;
  customerRut: string;
  branchCode: string;
  branchName: string;
  prescriptionReviewId: string;
  lineItems: Array<{
    variantId?: string;
    title: string;
    quantity: number;
    priceClp: number;
  }>;
}

export interface DraftOrderResult {
  draftOrderId: string;
  invoiceUrl: string;
  mode: 'live_shopify' | 'mock_sandbox';
}

export async function getShopifyAdminAccessToken(): Promise<{
  shopDomain: string;
  accessToken: string;
} | null> {
  const shopDomain = process.env.SHOPIFY_STORE_DOMAIN?.replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (!shopDomain) return null;

  if (process.env.SHOPIFY_ADMIN_ACCESS_TOKEN) {
    return { shopDomain, accessToken: process.env.SHOPIFY_ADMIN_ACCESS_TOKEN };
  }

  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  const tokenRes = await fetch(`https://${shopDomain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    }),
    cache: 'no-store',
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Shopify Client Credentials error (${tokenRes.status}): ${errText}`);
  }

  const tokenData = await tokenRes.json();
  return { shopDomain, accessToken: String(tokenData.access_token) };
}

export async function createApprovedPrescriptionDraftOrder(
  input: DraftOrderRequest
): Promise<DraftOrderResult> {
  const auth = await getShopifyAdminAccessToken();

  if (!auth) {
    const mockId = `DRAFT-RX-${Date.now()}`;
    return {
      draftOrderId: mockId,
      invoiceUrl: `https://tienda-demo.myshopify.com/invoices/${mockId}`,
      mode: 'mock_sandbox',
    };
  }

  const res = await fetch(`https://${auth.shopDomain}/admin/api/2025-01/draft_orders.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': auth.accessToken,
    },
    body: JSON.stringify({
      draft_order: {
        email: input.customerEmail,
        note: `Receta visada por QF (${input.prescriptionReviewId}) | Retiro exclusivo en sucursal ${input.branchName} (${input.branchCode}) | Verificación presencial de identidad y edad obligatoria.`,
        tags: `receta-aprobada-qf,sucursal-${input.branchCode},retiro-sucursal`,
        line_items: input.lineItems.map((item) =>
          item.variantId
            ? { variant_id: Number(item.variantId), quantity: item.quantity }
            : { title: item.title, price: String(item.priceClp), quantity: item.quantity }
        ),
        note_attributes: [
          { name: 'rut_cliente', value: input.customerRut },
          { name: 'sucursal_retiro', value: input.branchCode },
          { name: 'id_visacion_qf', value: input.prescriptionReviewId },
        ],
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Shopify Draft Order error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return {
    draftOrderId: String(data.draft_order.id),
    invoiceUrl: String(data.draft_order.invoice_url),
    mode: 'live_shopify',
  };
}
