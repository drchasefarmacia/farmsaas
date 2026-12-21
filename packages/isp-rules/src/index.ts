/**
 * Reglas normativas RM 2271/2022 (ISP) y D.S. 466/1984
 * Motor compartido entre apps/storefront y apps/admin
 */

export type SaleCondition =
  | 'venta_directa'
  | 'receta_simple'
  | 'receta_retenida'
  | 'receta_retenida_stock'
  | 'receta_cheque';

export type FractionUnitType = 'unit' | '100g' | '100ml';

export type StorageCondition = 'ambient_15_25' | 'cold_2_8' | 'frozen';

export interface IspSearchableProduct {
  name: string;
  activeIngredientDci: string;
  dosage: string;
  isBioequivalent: boolean;
}

export interface IspProduct extends IspSearchableProduct {
  id: string;
  packQuantity: number;
  fractionUnitType: FractionUnitType;
  saleCondition: SaleCondition;
  storageCondition: StorageCondition;
  bioequivalentGroupCode?: string | null;
  isCenabast: boolean;
  maxUnitsPerOrder: number;
}

/**
 * Art. 87° K letra f: Precio por producto fraccionado
 * - Comprimidos/cápsulas ('unit'): valor por 1 unidad
 * - Semisólidos ('100g'): valor por 100 gramos
 * - Líquidos ('100ml'): valor por 100 mL
 */
export function calculateFractionalPrice(
  priceClp: number,
  packQuantity: number,
  unitType: FractionUnitType
): number {
  if (packQuantity <= 0) return 0;
  const multiplier = unitType === 'unit' ? 1 : 100;
  return Math.round(((priceClp / packQuantity) * multiplier) * 100) / 100;
}

/**
 * Sección I.3.1 RM 2271: Buscador exacto de medicamentos.
 * Evita arrojar principios activos diferentes o asociaciones no solicitadas
 * cuando se busca un medicamento o dosis específica (ej. "Paracetamol 500").
 */
export function exactMedicationSearch<T extends IspSearchableProduct>(
  products: T[],
  rawQuery: string
): T[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const tokens = query.split(/\s+/).filter(Boolean);
  const queryLooksLikeAssociation = query.includes('+') || query.includes('/');

  return products
    .filter((p) => {
      const dci = String(p.activeIngredientDci || '').toLowerCase();
      const name = String(p.name || '').toLowerCase();
      const dosage = String(p.dosage || '').toLowerCase();
      const searchable = `${name} ${dci} ${dosage}`;

      // Todos los tokens buscados deben coincidir al inicio de palabra o dosis
      const allTokensMatch = tokens.every((token) => {
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(^|\\b|\\s)${escaped}`, 'i');
        return regex.test(searchable);
      });

      if (!allTokensMatch) return false;

      // Si el usuario buscó un principio activo único (sin "+" o "/"),
      // excluir asociaciones si no se solicitó explícitamente una asociación
      const productIsAssociation = dci.includes('+') || dci.includes('/');
      if (!queryLooksLikeAssociation && productIsAssociation && dci !== query) {
        return false;
      }

      return true;
    })
    // Priorizar bioequivalentes como primera opción (Sección II.1 pág. 11)
    .sort((a, b) => Number(Boolean(b.isBioequivalent)) - Number(Boolean(a.isBioequivalent)));
}

/**
 * Verifica mayoría de edad (>= 18 años) conforme a RM 2271 ISP.
 */
export function isAdultAtLeast18(
  birthDate: Date,
  referenceDate: Date = new Date()
): boolean {
  if (!(birthDate instanceof Date) || Number.isNaN(birthDate.getTime())) {
    return false;
  }
  let age = referenceDate.getUTCFullYear() - birthDate.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - birthDate.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getUTCDate() < birthDate.getUTCDate())
  ) {
    age--;
  }
  return age >= 18;
}

/**
 * Validaciones obligatorias de checkout según RM 2271:
 * - Prohibida venta de receta cheque en e-commerce (Art. 87° E)
 * - Prohibida compra por menores de edad (pág. 6)
 * - Obligatoriedad de receta previa al pago en productos con receta (pág. 13)
 * - Límite de unidades en venta directa por uso racional (pág. 13)
 */
export function validateCheckoutCompliance(params: {
  buyerBirthDate: Date;
  items: Array<{ product: IspProduct; quantity: number }>;
  hasUploadedPrescription: boolean;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // 1. Mayoría de edad (18 años en Chile)
  if (!isAdultAtLeast18(params.buyerBirthDate)) {
    errors.push('La compra de medicamentos por medios electrónicos está restringida a mayores de 18 años (RM 2271 ISP).');
  }

  let requiresPrescription = false;

  for (const item of params.items) {
    if (item.product.saleCondition === 'receta_cheque') {
      errors.push(`"${item.product.name}" tiene condición Receta Cheque y solo puede adquirirse presencialmente en farmacia (Art. 87° E).`);
    }

    if (
      item.product.saleCondition === 'receta_simple' ||
      item.product.saleCondition === 'receta_retenida' ||
      item.product.saleCondition === 'receta_retenida_stock'
    ) {
      requiresPrescription = true;
    }

    if (item.product.saleCondition === 'venta_directa' && item.quantity > item.product.maxUnitsPerOrder) {
      errors.push(
        `"${item.product.name}" excede el límite de ${item.product.maxUnitsPerOrder} unidades por compra (uso racional de medicamentos).`
      );
    }
  }

  if (requiresPrescription && !params.hasUploadedPrescription) {
    errors.push('Debe adjuntar su receta médica (electrónica o digitalizada) dentro del sistema antes de proceder al pago.');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Verifica si una medición de temperatura está dentro del rango sanitario aprobado.
 */
export function isTemperatureWithinRange(
  tempC: number,
  condition: StorageCondition
): boolean {
  if (condition === 'ambient_15_25') return tempC >= 15 && tempC <= 25;
  if (condition === 'cold_2_8') return tempC >= 2 && tempC <= 8;
  return tempC <= -15;
}

/**
 * Valida formato y dígito verificador (módulo 11) de un RUT chileno.
 */
export function isValidChileanRut(rawRut: string): boolean {
  const clean = String(rawRut || '').replace(/[.\-\s]/g, '').toUpperCase();
  if (!/^\d{7,8}[0-9K]$/.test(clean)) return false;
  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);
  let sum = 0;
  let multiplier = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const rem = 11 - (sum % 11);
  const expected = rem === 11 ? '0' : rem === 10 ? 'K' : String(rem);
  return dv === expected;
}

/**
 * Verifica los magic bytes reales de archivos subidos (PDF, JPG, PNG, WEBP)
 * para evitar archivos renombrados con extensión falsa.
 */
export function hasValidFileMagicBytes(buffer: ArrayBuffer, ext: string): boolean {
  const b = new Uint8Array(buffer);
  if (b.length < 4) return false;
  const normalizedExt = ext.toLowerCase();
  if (normalizedExt === 'pdf') {
    return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
  }
  if (normalizedExt === 'jpg' || normalizedExt === 'jpeg') {
    return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  }
  if (normalizedExt === 'png') {
    return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  }
  if (normalizedExt === 'webp') {
    return (
      b.length >= 12 &&
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 // WEBP
    );
  }
  return false;
}
