-- ============================================================================
-- Migración 007: Almacenamiento privado de tokens OAuth de Shopify (expiring)
-- Solo accesible desde el servidor con SUPABASE_SERVICE_ROLE_KEY (RLS sin políticas públicas)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.shopify_oauth_tokens (
  shop_domain TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.shopify_oauth_tokens ENABLE ROW LEVEL SECURITY;
