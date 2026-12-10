/**
 * Conector Shopify Admin API para flujo de medicamentos con receta:
 * 1. Cliente sube receta en formulario privado (sin pagar aún).
 * 2. QF revisa y aprueba en el SaaS Next.js.
 * 3. Al aprobar, este conector genera un Draft Order en Shopify con link de pago
 *    y retiro exclusivo en la sucursal autorizada seleccionada.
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

export async function createApprovedPrescriptionDraftOrder(
  input: DraftOrderRequest
): Promise<DraftOrderResult> {
  const shopDomain = process.env.SHOPIFY_STORE_DOMAIN;
  const adminToken = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN;

  if (!shopDomain || !adminToken) {
    const mockId = `DRAFT-RX-${Date.now()}`;
    return {
      draftOrderId: mockId,
      invoiceUrl: `https://tienda-demo.myshopify.com/invoices/${mockId}`,
      mode: 'mock_sandbox',
    };
  }

  const res = await fetch(`https://${shopDomain}/admin/api/2025-01/draft_orders.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': adminToken,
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
