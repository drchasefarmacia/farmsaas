# Farmacia Electrónica ISP + Ley N° 21.719

Sistema electrónico integrado de expendio de medicamentos y protección de datos sensibles de salud, diseñado desde cero para **3 sucursales con convenio CENABAST** y **todo tipo de despachos** (ambiente 15–25 °C, cadena de frío 2–8 °C, venta directa, receta simple y receta retenida).

## Marco Regulatorio Cubierto
- **Resolución Exenta RM N° 2271/2022 (ISP / ANAMED)**: Guía Técnica para el Expendio de Medicamentos por Medios Electrónicos.
- **D.S. N° 466/1984 (modificado por D.S. N° 58/2019)** y **D.S. N° 3/2010** del Ministerio de Salud.
- **Ley N° 21.719** (Protección de Datos Personales) y **Ley N° 20.584** (Derechos y Deberes de los Pacientes).
- **Ley N° 19.496** (Protección de los Derechos de los Consumidores).

## Estructura del Monorepo
- `apps/storefront`: E-commerce farmacéutico 100% normativo (buscador exacto, bioequivalentes priorizados, precio fraccionado, petitorio mínimo 223, CENABAST, bloqueo receta cheque, libro de reclamos público anonimizado).
- `apps/admin`: Backoffice clonado con módulos de **Ley 21.719** (RAT, EIPD, DPA, Brechas, ARSOP+) + **Sistema de Control Farmacéutico** (visación QF por sucursal, control por RUT bajo Criterio QF, despacho con cadena de frío, carpeta documental Anexos 1–4 y exportador XML ISP).
- `packages/isp-rules`: Motor compartido de reglas sanitarias (`calculateFractionalPrice`, `exactMedicationSearch`, `validateCheckoutCompliance`, `isTemperatureWithinRange`).
- `packages/supabase/migrations/004_pharmacy_isp_schema.sql`: Esquema SQL multi-sucursal, catálogo Art. 87° K, recetas cifradas, trazabilidad térmica y vista pública anonimizada de reclamos.
