-- ============================================================================
-- Migración 006: Agregar 4ª sucursal — Chillán · 5 de Abril 786 (SUC-04)
-- ============================================================================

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
VALUES (
  'SUC-04',
  'Chillán · 5 de Abril',
  '5 de Abril 786',
  'Chillán',
  'Región de Ñuble',
  '+56 9 0000 0000',
  'contacto@farmaciasdrchase.cl',
  'Por completar',
  'Por completar',
  'Por completar',
  true,
  24,
  -36.609400,
  -72.101100
)
ON CONFLICT (code) DO NOTHING;
