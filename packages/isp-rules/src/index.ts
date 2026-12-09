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

export interface IspProduct {
  id: string;
  name: string;
  activeIngredientDci: string;
  dosage: string;
  packQuantity: number;
  fractionUnitType: FractionUnitType;
  saleCondition: SaleCondition;
  storageCondition: StorageCondition;
  isBioequivalent: boolean;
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
export function exactMedicationSearch(
  products: IspProduct[],
  rawQuery: string
): IspProduct[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const tokens = query.split(/\s+/).filter(Boolean);

  return products
    .filter((p) => {
      const dci = p.activeIngredientDci.toLowerCase();
      const name = p.name.toLowerCase();
      const dosage = p.dosage.toLowerCase();
      const searchable = `${name} ${dci} ${dosage}`;

      // Todos los tokens buscados deben existir como palabras/números exactos
      const allTokensMatch = tokens.every((token) => {
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(^|\\b|\\s)${escaped}(\\b|\\s|$)`, 'i');
        return regex.test(searchable);
      });

      if (!allTokensMatch) return false;

      // Si el usuario buscó un principio activo único (sin "+" o "/"),
      // excluir asociaciones si hay coincidencia exacta con monodroga
      const queryLooksLikeAssociation = query.includes('+') || query.includes('/');
      const productIsAssociation = dci.includes('+') || dci.includes('/');
      if (!queryLooksLikeAssociation && productIsAssociation && dci !== query) {
        return false;
      }

      return true;
    })
    // Priorizar bioequivalentes como primera opción (Sección II.1 pág. 11)
    .sort((a, b) => Number(b.isBioequivalent) - Number(a.isBioequivalent));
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
  const today = new Date();
  let age = today.getFullYear() - params.buyerBirthDate.getFullYear();
  const monthDiff = today.getMonth() - params.buyerBirthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < params.buyerBirthDate.getDate())) {
    age--;
  }
  if (age < 18) {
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
