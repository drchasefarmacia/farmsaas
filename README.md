# SaaS Farmacéutico ISP + Ley N° 21.719 (Shopify + Next.js + ControlFarma)

Arquitectura alineada con la propuesta comercial **WU-2026-5853 / REV. 10** para farmacia de **3 sucursales con convenio CENABAST**:

- **Tienda Shopify:** Catálogo farmacéutico, búsqueda y fichas Art. 87° K, bioequivalentes y petitorio mínimo.
- **SaaS Farmacéutico (`apps/admin` en Next.js + Supabase):**
  - Panel por sucursal (3 sucursales autorizadas ISP)
  - Bandeja de **Visación de Recetas QF** (pre-pago → Shopify Draft Order → retiro en sucursal)
  - **Libro de Reclamos Electrónico** (gestión DT + vista pública anonimizada)
  - **Despacho, Etiqueta Electrónica y Cadena de Frío** (15–25 °C y 2–8 °C)
  - **Privacidad Ley N° 21.719 + Ley N° 20.584** (RAT, EIPD, DPA, Brechas, ARSOP+)
  - **Carpeta Documental ISP (Anexos 1–4)** y **Exportador XML**
  - **Integración ControlFarma API** (productos, stock por sucursal, precios y puntos por RUT)
- **Formularios y Widgets embebidos (`apps/widget` + APIs en Next.js):**
  - RUT + edad declarada, carga privada de recetas, selector de sucursal cercana (Google Maps + stock ControlFarma) y consulta de puntos.
