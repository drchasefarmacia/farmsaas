import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Conector Shopify Admin API (2026):
 * - Soporta Expiring Offline Tokens + rotación automática de `refresh_token`
 *   persistida en `public.shopify_oauth_tokens` (Supabase, solo service_role).
 * - Fallback a `SHOPIFY_ADMIN_ACCESS_TOKEN` o `client_credentials` si está permitido.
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

async function refreshShopifyToken(
  shopDomain: string,
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<{ accessToken: string; refreshToken: string; expiresAt: string }> {
  const res = await fetch(`https://${shopDomain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    }),
    cache: 'no-store',
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Shopify refresh_token error (${res.status}): ${text}`);
  }

  const data = JSON.parse(text);
  const expiresInSec = Number(data.expires_in || 3600);
  const expiresAt = new Date(Date.now() + expiresInSec * 1000).toISOString();

  return {
    accessToken: String(data.access_token),
    refreshToken: String(data.refresh_token || refreshToken),
    expiresAt,
  };
}

export async function getShopifyAdminAccessToken(): Promise<{
  shopDomain: string;
  accessToken: string;
} | null> {
  const shopDomain = process.env.SHOPIFY_STORE_DOMAIN?.replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (!shopDomain) return null;

  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
  const envRefreshToken = process.env.SHOPIFY_REFRESH_TOKEN;

  // 1. Intentar leer/renovar desde Supabase (soporta rotación de refresh_token)
  if (clientId && clientSecret && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supabase = createAdminClient();
      const { data: row } = await supabase
        .from('shopify_oauth_tokens')
        .select('access_token, refresh_token, expires_at')
        .eq('shop_domain', shopDomain)
        .maybeSingle();

      const nowPlusBuffer = Date.now() + 2 * 60 * 1000;
      if (row?.access_token && row?.expires_at && new Date(row.expires_at).getTime() > nowPlusBuffer) {
        return { shopDomain, accessToken: row.access_token };
      }

      const tokenToRefresh = row?.refresh_token || envRefreshToken;
      if (tokenToRefresh) {
        const refreshed = await refreshShopifyToken(
          shopDomain,
          clientId,
          clientSecret,
          tokenToRefresh
        );
        await supabase.from('shopify_oauth_tokens').upsert(
          {
            shop_domain: shopDomain,
            access_token: refreshed.accessToken,
            refresh_token: refreshed.refreshToken,
            expires_at: refreshed.expiresAt,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'shop_domain' }
        );
        return { shopDomain, accessToken: refreshed.accessToken };
      }
    } catch (err) {
      console.error('[shopify] Error en renovación automática desde Supabase:', err);
    }
  }

  // 2. Fallback: refresh directo con env var (si aún no existe la tabla 007)
  if (clientId && clientSecret && envRefreshToken) {
    const refreshed = await refreshShopifyToken(shopDomain, clientId, clientSecret, envRefreshToken);
    return { shopDomain, accessToken: refreshed.accessToken };
  }

  // 3. Fallback: token directo en env
  if (process.env.SHOPIFY_ADMIN_ACCESS_TOKEN) {
    return { shopDomain, accessToken: process.env.SHOPIFY_ADMIN_ACCESS_TOKEN };
  }

  // 4. Fallback: Client Credentials Grant (solo tiendas donde Shopify lo permita)
  if (!clientId || !clientSecret) return null;

  const tokenRes = await fetch(`https://${shopDomain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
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

  const mutation = `
    mutation draftOrderCreate($input: DraftOrderInput!) {
      draftOrderCreate(input: $input) {
        draftOrder {
          id
          invoiceUrl
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

  // Minimización de datos (Ley 21.719): no enviamos email ni RUT a Shopify vía API;
  // la trazabilidad se mantiene con id_visacion_qf y el link se envía vía Resend.
  const lineItems = input.lineItems.map((item) =>
    item.variantId
      ? {
          variantId: item.variantId.startsWith('gid://')
            ? item.variantId
            : `gid://shopify/ProductVariant/${item.variantId}`,
          quantity: item.quantity,
        }
      : {
          title: item.title,
          originalUnitPrice: String(item.priceClp),
          quantity: item.quantity,
        }
  );

  const res = await fetch(`https://${auth.shopDomain}/admin/api/2025-01/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Shopify-Access-Token': auth.accessToken,
    },
    body: JSON.stringify({
      query: mutation,
      variables: {
        input: {
          note: `Receta visada por QF (${input.prescriptionReviewId}) | Retiro exclusivo en sucursal ${input.branchName} (${input.branchCode}) | Verificación presencial de identidad y edad obligatoria.`,
          tags: ['receta-aprobada-qf', `sucursal-${input.branchCode}`, 'retiro-sucursal'],
          lineItems,
          customAttributes: [
            { key: 'sucursal_retiro', value: input.branchCode },
            { key: 'id_visacion_qf', value: input.prescriptionReviewId },
          ],
        },
      },
    }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Shopify Draft Order error (${res.status}): ${text}`);
  }

  const data = JSON.parse(text);
  if (data.errors?.length) {
    throw new Error(`Shopify GraphQL error: ${data.errors.map((e: any) => e.message).join('; ')}`);
  }

  const payload = data?.data?.draftOrderCreate;
  if (payload?.userErrors?.length) {
    throw new Error(
      `Shopify Draft Order error: ${payload.userErrors.map((e: any) => e.message).join('; ')}`
    );
  }

  const draft = payload?.draftOrder;
  if (!draft?.id || !draft?.invoiceUrl) {
    throw new Error(`Shopify no devolvió el Draft Order esperado: ${text}`);
  }

  return {
    draftOrderId: String(draft.id),
    invoiceUrl: String(draft.invoiceUrl),
    mode: 'live_shopify',
  };
}
