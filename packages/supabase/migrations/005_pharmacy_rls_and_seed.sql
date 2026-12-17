-- ============================================================================
-- Migración 005: Políticas RLS, Buckets Privados, Columnas Faltantes y Seed
-- Farmacias Dr. Chase (3 sucursales: Chillán Centro, Alonso de Ercilla, Concepción)
-- ============================================================================

-- 1. Columnas adicionales requeridas por Google Maps y Shopify Draft Orders
ALTER TABLE public.pharmacy_branches
  ADD COLUMN IF NOT EXISTS lat NUMERIC(9,6),
  ADD COLUMN IF NOT EXISTS lng NUMERIC(9,6);

ALTER TABLE public.pharmacy_orders
  ADD COLUMN IF NOT EXISTS shopify_draft_order_id TEXT,
  ADD COLUMN IF NOT EXISTS shopify_invoice_url TEXT;

-- 2. Buckets privados en Supabase Storage (recetas médicas y carpeta documental ISP)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'prescriptions',
    'prescriptions',
    false,
    10485760, -- 10 MB
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'isp-documents',
    'isp-documents',
    false,
    20971520, -- 20 MB
    ARRAY['application/pdf', 'image/jpeg', 'image/png']
  )
ON CONFLICT (id) DO NOTHING;

-- Helper: verifica si el usuario autenticado es operador/QF/DT o administrador
CREATE OR REPLACE FUNCTION public.is_pharmacy_staff()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_profiles
    WHERE id = auth.uid()
      AND role IN ('agency_admin', 'client_operator')
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.is_pharmacy_viewer()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_profiles
    WHERE id = auth.uid()
      AND role IN ('agency_admin', 'client_operator', 'client_viewer')
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- 3. Políticas RLS para tablas sanitarias (service_role bypassa RLS para rutas API públicas controladas)
-- Sucursales
DROP POLICY IF EXISTS "pharmacy_branches_select_staff" ON public.pharmacy_branches;
CREATE POLICY "pharmacy_branches_select_staff" ON public.pharmacy_branches
  FOR SELECT TO authenticated USING (public.is_pharmacy_viewer());

DROP POLICY IF EXISTS "pharmacy_branches_write_staff" ON public.pharmacy_branches;
CREATE POLICY "pharmacy_branches_write_staff" ON public.pharmacy_branches
  FOR ALL TO authenticated USING (public.is_pharmacy_staff()) WITH CHECK (public.is_pharmacy_staff());

-- Productos
DROP POLICY IF EXISTS "pharmacy_products_select_staff" ON public.pharmacy_products;
CREATE POLICY "pharmacy_products_select_staff" ON public.pharmacy_products
  FOR SELECT TO authenticated USING (public.is_pharmacy_viewer());

DROP POLICY IF EXISTS "pharmacy_products_write_staff" ON public.pharmacy_products;
CREATE POLICY "pharmacy_products_write_staff" ON public.pharmacy_products
  FOR ALL TO authenticated USING (public.is_pharmacy_staff()) WITH CHECK (public.is_pharmacy_staff());

-- Inventario por sucursal
DROP POLICY IF EXISTS "branch_inventory_select_staff" ON public.branch_inventory;
CREATE POLICY "branch_inventory_select_staff" ON public.branch_inventory
  FOR SELECT TO authenticated USING (public.is_pharmacy_viewer());

DROP POLICY IF EXISTS "branch_inventory_write_staff" ON public.branch_inventory;
CREATE POLICY "branch_inventory_write_staff" ON public.branch_inventory
  FOR ALL TO authenticated USING (public.is_pharmacy_staff()) WITH CHECK (public.is_pharmacy_staff());

-- Pedidos
DROP POLICY IF EXISTS "pharmacy_orders_select_staff" ON public.pharmacy_orders;
CREATE POLICY "pharmacy_orders_select_staff" ON public.pharmacy_orders
  FOR SELECT TO authenticated USING (public.is_pharmacy_viewer());

DROP POLICY IF EXISTS "pharmacy_orders_write_staff" ON public.pharmacy_orders;
CREATE POLICY "pharmacy_orders_write_staff" ON public.pharmacy_orders
  FOR ALL TO authenticated USING (public.is_pharmacy_staff()) WITH CHECK (public.is_pharmacy_staff());

-- Ítems de pedido
DROP POLICY IF EXISTS "pharmacy_order_items_select_staff" ON public.pharmacy_order_items;
CREATE POLICY "pharmacy_order_items_select_staff" ON public.pharmacy_order_items
  FOR SELECT TO authenticated USING (public.is_pharmacy_viewer());

DROP POLICY IF EXISTS "pharmacy_order_items_write_staff" ON public.pharmacy_order_items;
CREATE POLICY "pharmacy_order_items_write_staff" ON public.pharmacy_order_items
  FOR ALL TO authenticated USING (public.is_pharmacy_staff()) WITH CHECK (public.is_pharmacy_staff());

-- Visaciones de recetas QF (datos sensibles de salud — solo personal QF/DT/admin)
DROP POLICY IF EXISTS "prescriptions_qf_review_staff_only" ON public.prescriptions_qf_review;
CREATE POLICY "prescriptions_qf_review_staff_only" ON public.prescriptions_qf_review
  FOR ALL TO authenticated USING (public.is_pharmacy_staff()) WITH CHECK (public.is_pharmacy_staff());

-- Control térmico y entregas
DROP POLICY IF EXISTS "dispatch_temperature_logs_select_staff" ON public.dispatch_temperature_logs;
CREATE POLICY "dispatch_temperature_logs_select_staff" ON public.dispatch_temperature_logs
  FOR SELECT TO authenticated USING (public.is_pharmacy_viewer());

DROP POLICY IF EXISTS "dispatch_temperature_logs_write_staff" ON public.dispatch_temperature_logs;
CREATE POLICY "dispatch_temperature_logs_write_staff" ON public.dispatch_temperature_logs
  FOR ALL TO authenticated USING (public.is_pharmacy_staff()) WITH CHECK (public.is_pharmacy_staff());

-- Libro de reclamos (tabla base con PII — solo staff autenticado; vista pública va vía API service_role)
DROP POLICY IF EXISTS "pharmacy_complaints_staff_only" ON public.pharmacy_complaints;
CREATE POLICY "pharmacy_complaints_staff_only" ON public.pharmacy_complaints
  FOR ALL TO authenticated USING (public.is_pharmacy_staff()) WITH CHECK (public.is_pharmacy_staff());

-- Carpeta documental ISP
DROP POLICY IF EXISTS "isp_compliance_documents_select_staff" ON public.isp_compliance_documents;
CREATE POLICY "isp_compliance_documents_select_staff" ON public.isp_compliance_documents
  FOR SELECT TO authenticated USING (public.is_pharmacy_viewer());

DROP POLICY IF EXISTS "isp_compliance_documents_write_staff" ON public.isp_compliance_documents;
CREATE POLICY "isp_compliance_documents_write_staff" ON public.isp_compliance_documents
  FOR ALL TO authenticated USING (public.is_pharmacy_staff()) WITH CHECK (public.is_pharmacy_staff());

-- 4. Políticas de Supabase Storage para buckets privados
DROP POLICY IF EXISTS "storage_prescriptions_staff" ON storage.objects;
CREATE POLICY "storage_prescriptions_staff" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'prescriptions' AND public.is_pharmacy_staff())
  WITH CHECK (bucket_id = 'prescriptions' AND public.is_pharmacy_staff());

DROP POLICY IF EXISTS "storage_isp_docs_staff" ON storage.objects;
CREATE POLICY "storage_isp_docs_staff" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'isp-documents' AND public.is_pharmacy_staff())
  WITH CHECK (bucket_id = 'isp-documents' AND public.is_pharmacy_staff());

-- 5. Seed idempotente de las 3 sucursales oficiales de Farmacias Dr. Chase
INSERT INTO public.pharmacy_branches (
  code,
  name,
  address,
  commune,
  region,
  phone,
  email,
  sanitary_resolution_number,
  technical_director_name,
  technical_director_rut,
  has_cenabast_agreement,
  max_dispatch_hours,
  lat,
  lng
)
VALUES
  (
    'SUC-01',
    'Chillán Centro',
    'Constitución 810',
    'Chillán',
    'Región de Ñuble',
    '+56 9 0000 0000',
    'contacto@farmaciasdrchase.cl',
    'Por completar',
    'Por completar',
    'Por completar',
    true,
    24,
    -36.606600,
    -72.103400
  ),
  (
    'SUC-02',
    'Chillán · Alonso de Ercilla',
    'Alonso de Ercilla 4980',
    'Chillán',
    'Región de Ñuble',
    '+56 9 0000 0000',
    'contacto@farmaciasdrchase.cl',
    'Por completar',
    'Por completar',
    'Por completar',
    true,
    24,
    -36.619200,
    -72.073600
  ),
  (
    'SUC-03',
    'Concepción',
    'Av. Ramón Carrasco 684',
    'Concepción',
    'Región del Biobío',
    '+56 9 0000 0000',
    'contacto@farmaciasdrchase.cl',
    'Por completar',
    'Por completar',
    'Por completar',
    true,
    24,
    -36.801200,
    -73.046800
  )
ON CONFLICT (code) DO NOTHING;
