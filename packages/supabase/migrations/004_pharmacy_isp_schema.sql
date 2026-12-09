-- ============================================================================
-- Migración 004: Esquema Farmacia Electrónica ISP (RM 2271/2022, D.S. 466/1984)
-- + Protección de Datos Sensibles de Salud (Ley 21.719 y Ley 20.584)
-- Diseñado para: 3 sucursales con convenio CENABAST y todo tipo de despachos
-- (Venta directa, Receta simple, Receta retenida, Ambiente 15-25°C y Frío 2-8°C)
-- ============================================================================

-- 1. ESTABLECIMIENTOS FARMACÉUTICOS (1 autorización ISP por sucursal)
CREATE TABLE IF NOT EXISTS public.pharmacy_branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE, -- ej: SUC-01, SUC-02, SUC-03
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  commune TEXT NOT NULL,
  region TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  whatsapp_consultas TEXT, -- Solo consultas generales (prohibido recetas/pagos)
  sanitary_resolution_number TEXT NOT NULL,
  isp_ecommerce_resolution_number TEXT, -- Se publica en portada al ser autorizada
  isp_ecommerce_resolution_url TEXT,
  technical_director_name TEXT NOT NULL,
  technical_director_rut TEXT NOT NULL,
  has_cenabast_agreement BOOLEAN NOT NULL DEFAULT true,
  coverage_communes JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{region, province, commune, carrier_type, carrier_name}]
  max_dispatch_hours INTEGER NOT NULL DEFAULT 24,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. CATÁLOGO FARMACÉUTICO (Art. 87° K, Petitorio Mínimo 223, Bioequivalentes, CENABAST)
CREATE TYPE public.sale_condition_enum AS ENUM (
  'venta_directa',
  'receta_simple',
  'receta_retenida',
  'receta_retenida_stock',
  'receta_cheque' -- Prohibida en e-commerce (Art. 87° E), solo exhibición "SOLO VENTA EN LOCAL"
);

CREATE TYPE public.storage_condition_enum AS ENUM (
  'ambient_15_25', -- 15°C a 25°C
  'cold_2_8',      -- 2°C a 8°C (Cadena de frío)
  'frozen'         -- Congelado según fabricante
);

CREATE TYPE public.fraction_unit_enum AS ENUM (
  'unit',   -- Por 1 comprimido o cápsula
  '100g',   -- Por 100 g (formas semisólidas)
  '100ml'   -- Por 100 mL (formas líquidas)
);

CREATE TABLE IF NOT EXISTS public.pharmacy_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  isp_sanitary_registry TEXT NOT NULL, -- Registro sanitario ISP
  name TEXT NOT NULL, -- Nombre comercial o genérico
  active_ingredient_dci TEXT NOT NULL, -- Denominación Común Internacional (principio activo exacto)
  pharmaceutical_form TEXT NOT NULL, -- Comprimidos, cápsulas, jarabe, crema, etc.
  dosage TEXT NOT NULL, -- Ej: 500 mg por comprimido, 30 mg / 5 mL
  pack_quantity NUMERIC(10,2) NOT NULL CHECK (pack_quantity > 0), -- Unidades, gramos o mL totales del envase
  fraction_unit_type public.fraction_unit_enum NOT NULL DEFAULT 'unit',
  sale_condition public.sale_condition_enum NOT NULL,
  storage_condition public.storage_condition_enum NOT NULL DEFAULT 'ambient_15_25',
  is_bioequivalent BOOLEAN NOT NULL DEFAULT false,
  bioequivalent_group_code TEXT, -- Agrupa misma molécula + dosis + forma farmacéutica (Art. 87° F)
  is_petitorio_minimo BOOLEAN NOT NULL DEFAULT false, -- Lista de 223 medicamentos Art. 94° D.S. 466
  is_cenabast BOOLEAN NOT NULL DEFAULT false, -- Diferencia stock intermediado por CENABAST
  secondary_pack_image_url TEXT NOT NULL, -- Foto nítida del envase secundario (Art. 87° K letra a)
  patient_leaflet_info TEXT, -- Posología/advertencias: SOLO visible si sale_condition = 'venta_directa'
  max_units_per_order INTEGER NOT NULL DEFAULT 3, -- Uso racional en venta directa
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_dci_exact ON public.pharmacy_products (lower(active_ingredient_dci));
CREATE INDEX IF NOT EXISTS idx_products_bioeq_group ON public.pharmacy_products (bioequivalent_group_code) WHERE bioequivalent_group_code IS NOT NULL;

-- 3. INVENTARIO POR SUCURSAL (Stock físico independiente + etiquetas RM 2271 pág. 12)
CREATE TYPE public.availability_status_enum AS ENUM (
  'AVAILABLE',
  'AGOTADO',          -- Falta de stock en el local
  'SOLO_VENTA_LOCAL', -- Psicotrópicos, receta cheque o definición de la sucursal
  'NO_DISPONIBLE'     -- Quiebre de stock a nivel nacional (requiere carta de desabastecimiento)
);

CREATE TABLE IF NOT EXISTS public.branch_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.pharmacy_branches(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.pharmacy_products(id) ON DELETE CASCADE,
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  price_clp INTEGER NOT NULL CHECK (price_clp >= 0),
  fractional_price_clp NUMERIC(10,2) NOT NULL CHECK (fractional_price_clp >= 0),
  availability_status public.availability_status_enum NOT NULL DEFAULT 'AVAILABLE',
  shortage_letter_url TEXT, -- Obligatorio cuando availability_status = 'NO_DISPONIBLE'
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (branch_id, product_id)
);

-- 4. PEDIDOS DE EXPENDIO ELECTRÓNICO (Asignado estrictamente a 1 sucursal, sin acopio intermedio)
CREATE TYPE public.delivery_type_enum AS ENUM (
  'pickup',
  'own_delivery',
  'third_party_delivery'
);

CREATE TABLE IF NOT EXISTS public.pharmacy_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  branch_id UUID NOT NULL REFERENCES public.pharmacy_branches(id),
  buyer_full_name TEXT NOT NULL,
  buyer_rut TEXT NOT NULL,
  buyer_birth_date DATE NOT NULL,
  is_adult_verified BOOLEAN NOT NULL DEFAULT false, -- Prohibido expendio a menores de edad
  buyer_email TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  delivery_address TEXT,
  delivery_commune TEXT,
  delivery_type public.delivery_type_enum NOT NULL,
  requires_prescription BOOLEAN NOT NULL DEFAULT false,
  requires_retained_prescription BOOLEAN NOT NULL DEFAULT false,
  requires_cold_chain BOOLEAN NOT NULL DEFAULT false,
  total_clp INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_qf_review', -- pending_qf_review, approved_qf, rejected_qf, preparing, dispatched, delivered, cancelled
  dispatch_label_url TEXT, -- Copia inmutable de la etiqueta electrónica en expediente de venta
  external_doc_hides_meds BOOLEAN NOT NULL DEFAULT true, -- Art. 87° N: boleta/guía externa no muestra detalle
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pharmacy_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.pharmacy_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.pharmacy_products(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_clp INTEGER NOT NULL,
  is_cenabast_sale BOOLEAN NOT NULL DEFAULT false,
  sale_condition public.sale_condition_enum NOT NULL,
  storage_condition public.storage_condition_enum NOT NULL
);

-- 5. REGISTRO DE RECETAS Y VISACIÓN DEL QUÍMICO FARMACÉUTICO (Sección II.4.2 RM 2271)
CREATE TYPE public.qf_review_status_enum AS ENUM (
  'PENDIENTE',
  'APROBADA',
  'RECHAZADA',
  'APROBADA_CRITERIO_QF'
);

CREATE TABLE IF NOT EXISTS public.prescriptions_qf_review (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.pharmacy_orders(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.pharmacy_branches(id),
  buyer_rut TEXT NOT NULL, -- Trazabilidad de recurrencia para APROBADA_CRITERIO_QF
  prescription_format TEXT NOT NULL CHECK (prescription_format IN ('electronica', 'digitalizada', 'sin_receta_criterio_qf')),
  encrypted_file_path TEXT, -- Ruta en bucket privado de Supabase Storage
  intermediate_qf_user_id UUID REFERENCES auth.users(id),
  final_branch_qf_user_id UUID REFERENCES auth.users(id), -- Obligatorio QF de la sucursal que expende
  qf_status public.qf_review_status_enum NOT NULL DEFAULT 'PENDIENTE',
  qf_notes TEXT, -- Motivo de rechazo o justificación de tratamiento crónico (Criterio QF)
  physical_rx_collected_at_delivery BOOLEAN DEFAULT false, -- Para receta retenida
  physical_rx_verified_by_dt BOOLEAN DEFAULT false, -- Verificación DT correspondencia físico vs digital
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rx_rut_criterio_qf ON public.prescriptions_qf_review (buyer_rut, qf_status);

-- 6. CONTROL DE TEMPERATURA, HUMEDAD Y ENTREGA DE DESPACHOS (Capítulo III + Anexo 2 y 3)
CREATE TABLE IF NOT EXISTS public.dispatch_temperature_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.pharmacy_orders(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.pharmacy_branches(id),
  checkpoint TEXT NOT NULL CHECK (checkpoint IN ('departure_pharmacy', 'in_transit', 'delivery_patient')),
  temperature_c NUMERIC(5,2) NOT NULL,
  humidity_pct NUMERIC(5,2) NOT NULL,
  device_serial TEXT NOT NULL, -- Trazabilidad termohigrómetro / datalogger calibrado
  within_approved_range BOOLEAN NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  recorded_by UUID REFERENCES auth.users(id),
  -- Datos de cierre de entrega (cuando checkpoint = 'delivery_patient')
  recipient_full_name TEXT,
  recipient_rut TEXT,
  recipient_is_adult BOOLEAN,
  delivery_conforme BOOLEAN,
  incident_type TEXT CHECK (incident_type IN ('none', 'temp_excursion', 'wrong_address', 'no_recipient', 'route_delay', 'dispatch_error', 'product_damage')) DEFAULT 'none',
  incident_notes TEXT
);

-- 7. LIBRO DE RECLAMOS ELECTRÓNICO (Sección I.2.5 y II.2 RM 2271)
CREATE TABLE IF NOT EXISTS public.pharmacy_complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_code TEXT NOT NULL UNIQUE, -- Código estructurado de consulta
  branch_id UUID REFERENCES public.pharmacy_branches(id),
  complainant_full_name TEXT NOT NULL, -- Confidencial (oculto en vista pública)
  complainant_rut TEXT NOT NULL,       -- Confidencial (oculto en vista pública)
  complainant_email TEXT NOT NULL,     -- Confidencial (oculto en vista pública)
  complainant_phone TEXT NOT NULL,     -- Confidencial (oculto en vista pública)
  category TEXT NOT NULL CHECK (category IN (
    'problemas_compra',
    'problemas_despacho',
    'stock_medicamentos',
    'producto_faltante',
    'sin_bioequivalente',
    'otro'
  )),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ingresado' CHECK (status IN ('ingresado', 'en_revision_dt', 'resuelto')),
  dt_resolution_text TEXT,
  user_conformity BOOLEAN,
  resolved_by_dt UUID REFERENCES auth.users(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Vista Pública Anonimizada obligatoria por ISP (pág. 7 y 12)
CREATE OR REPLACE VIEW public.public_pharmacy_complaints AS
SELECT
  id,
  complaint_code,
  branch_id,
  category,
  description,
  status,
  dt_resolution_text,
  user_conformity,
  resolved_at,
  created_at
FROM public.pharmacy_complaints;

-- 8. CARPETA DOCUMENTAL Y CERTIFICACIONES ISP (Anexos 1, 2, 3 y 4)
CREATE TABLE IF NOT EXISTS public.isp_compliance_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.pharmacy_branches(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL CHECK (doc_type IN (
    'politica_transporte',
    'convenio_calidad_dpa',
    'declaracion_cobertura',
    'procedimiento_despacho',
    'protocolo_termico_ambiente',
    'protocolo_termico_frio',
    'certificado_calibracion',
    'carta_desabastecimiento',
    'resolucion_isp'
  )),
  doc_code TEXT NOT NULL,
  title TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  valid_from DATE NOT NULL,
  valid_until DATE,
  approved_by_dt_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Habilitar RLS en todas las tablas sanitarias
ALTER TABLE public.pharmacy_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescriptions_qf_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_temperature_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.isp_compliance_documents ENABLE ROW LEVEL SECURITY;
