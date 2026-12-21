import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFractionalPrice,
  exactMedicationSearch,
  hasValidFileMagicBytes,
  isAdultAtLeast18,
  isTemperatureWithinRange,
  isValidChileanRut,
  validateCheckoutCompliance,
  type IspProduct,
} from './index.ts';

const sampleProducts: IspProduct[] = [
  {
    id: 'p1',
    name: 'Paracetamol 500 mg Laboratorio Chile',
    activeIngredientDci: 'Paracetamol',
    dosage: '500 mg',
    packQuantity: 16,
    fractionUnitType: 'unit',
    saleCondition: 'venta_directa',
    storageCondition: 'ambient_15_25',
    isBioequivalent: false,
    isCenabast: false,
    maxUnitsPerOrder: 3,
  },
  {
    id: 'p2',
    name: 'Paracetamol 500 mg Bioequivalente',
    activeIngredientDci: 'Paracetamol',
    dosage: '500 mg',
    packQuantity: 20,
    fractionUnitType: 'unit',
    saleCondition: 'venta_directa',
    storageCondition: 'ambient_15_25',
    isBioequivalent: true,
    isCenabast: true,
    maxUnitsPerOrder: 3,
  },
  {
    id: 'p3',
    name: 'Tapsin Compuesto 500 mg',
    activeIngredientDci: 'Paracetamol + Cafeína',
    dosage: '500 mg / 65 mg',
    packQuantity: 12,
    fractionUnitType: 'unit',
    saleCondition: 'venta_directa',
    storageCondition: 'ambient_15_25',
    isBioequivalent: false,
    isCenabast: false,
    maxUnitsPerOrder: 2,
  },
  {
    id: 'p4',
    name: 'Cefuroxima 500 mg',
    activeIngredientDci: 'Cefuroxima',
    dosage: '500 mg',
    packQuantity: 14,
    fractionUnitType: 'unit',
    saleCondition: 'receta_retenida',
    storageCondition: 'ambient_15_25',
    isBioequivalent: true,
    isCenabast: false,
    maxUnitsPerOrder: 2,
  },
  {
    id: 'p5',
    name: 'Metilfenidato 10 mg',
    activeIngredientDci: 'Metilfenidato',
    dosage: '10 mg',
    packQuantity: 30,
    fractionUnitType: 'unit',
    saleCondition: 'receta_cheque',
    storageCondition: 'ambient_15_25',
    isBioequivalent: false,
    isCenabast: false,
    maxUnitsPerOrder: 1,
  },
];

describe('Reglas normativas RM 2271 ISP', () => {
  it('calcula precio fraccionado por unidad, 100g y 100mL (Art. 87° K)', () => {
    assert.equal(calculateFractionalPrice(2000, 20, 'unit'), 100);
    assert.equal(calculateFractionalPrice(4500, 50, '100g'), 9000);
    assert.equal(calculateFractionalPrice(3000, 120, '100ml'), 2500);
    assert.equal(calculateFractionalPrice(3000, 0, 'unit'), 0);
  });

  it('prioriza bioequivalentes y excluye asociaciones al buscar monodroga (Sección I.3.1)', () => {
    const results = exactMedicationSearch(sampleProducts, 'Paracetamol 500');
    assert.equal(results.length, 2);
    assert.equal(results[0].id, 'p2'); // Bioequivalente primero
    assert.equal(results[1].id, 'p1');
    assert.equal(
      results.some((p) => p.id === 'p3'),
      false
    );
  });

  it('incluye asociaciones cuando el usuario busca explícitamente con "+"', () => {
    const results = exactMedicationSearch(sampleProducts, 'Paracetamol + Cafeína');
    assert.equal(results.length, 1);
    assert.equal(results[0].id, 'p3');
  });

  it('verifica mayoría de edad >= 18 años con precisión de día/mes', () => {
    const ref = new Date('2026-12-21T12:00:00Z');
    assert.equal(isAdultAtLeast18(new Date('2008-12-21T00:00:00Z'), ref), true);
    assert.equal(isAdultAtLeast18(new Date('2008-12-22T00:00:00Z'), ref), false);
    assert.equal(isAdultAtLeast18(new Date('1990-05-10T00:00:00Z'), ref), true);
    assert.equal(isAdultAtLeast18(new Date('invalid'), ref), false);
  });

  it('bloquea menores de edad, receta cheque y exceso de unidades en checkout', () => {
    const minorCheck = validateCheckoutCompliance({
      buyerBirthDate: new Date('2015-01-01'),
      items: [{ product: sampleProducts[1], quantity: 1 }],
      hasUploadedPrescription: false,
    });
    assert.equal(minorCheck.valid, false);
    assert.ok(minorCheck.errors.some((e) => e.includes('mayores de 18')));

    const chequeCheck = validateCheckoutCompliance({
      buyerBirthDate: new Date('1990-01-01'),
      items: [{ product: sampleProducts[4], quantity: 1 }],
      hasUploadedPrescription: true,
    });
    assert.equal(chequeCheck.valid, false);
    assert.ok(chequeCheck.errors.some((e) => e.includes('Receta Cheque')));

    const rxMissingCheck = validateCheckoutCompliance({
      buyerBirthDate: new Date('1990-01-01'),
      items: [{ product: sampleProducts[3], quantity: 1 }],
      hasUploadedPrescription: false,
    });
    assert.equal(rxMissingCheck.valid, false);
    assert.ok(rxMissingCheck.errors.some((e) => e.includes('adjuntar su receta')));

    const limitCheck = validateCheckoutCompliance({
      buyerBirthDate: new Date('1990-01-01'),
      items: [{ product: sampleProducts[1], quantity: 5 }],
      hasUploadedPrescription: false,
    });
    assert.equal(limitCheck.valid, false);
    assert.ok(limitCheck.errors.some((e) => e.includes('excede el límite')));

    const okCheck = validateCheckoutCompliance({
      buyerBirthDate: new Date('1990-01-01'),
      items: [{ product: sampleProducts[3], quantity: 1 }],
      hasUploadedPrescription: true,
    });
    assert.equal(okCheck.valid, true);
  });

  it('valida rangos térmicos de cadena de frío y ambiente', () => {
    assert.equal(isTemperatureWithinRange(20, 'ambient_15_25'), true);
    assert.equal(isTemperatureWithinRange(28, 'ambient_15_25'), false);
    assert.equal(isTemperatureWithinRange(5.2, 'cold_2_8'), true);
    assert.equal(isTemperatureWithinRange(9.1, 'cold_2_8'), false);
    assert.equal(isTemperatureWithinRange(-18, 'frozen'), true);
    assert.equal(isTemperatureWithinRange(-10, 'frozen'), false);
  });
});

describe('Seguridad: RUT chileno y magic bytes de archivos', () => {
  it('valida RUT chileno con módulo 11 (incluyendo K y 0)', () => {
    assert.equal(isValidChileanRut('12.345.678-5'), true);
    assert.equal(isValidChileanRut('11111111-1'), true);
    assert.equal(isValidChileanRut('7.654.321-K'), false); // DV real es 6
    assert.equal(isValidChileanRut('7.654.321-6'), true);
    assert.equal(isValidChileanRut('12.345.678-9'), false);
    assert.equal(isValidChileanRut('abc'), false);
    assert.equal(isValidChileanRut(''), false);
  });

  it('valida magic bytes reales para PDF, JPG, PNG y WEBP y rechaza archivos falsificados', () => {
    const pdfBuf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]).buffer; // %PDF-
    const jpgBuf = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]).buffer;
    const pngBuf = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]).buffer;
    const webpBuf = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]).buffer;
    const htmlSpoof = new TextEncoder().encode('<script>alert(1)</script>').buffer;

    assert.equal(hasValidFileMagicBytes(pdfBuf, 'pdf'), true);
    assert.equal(hasValidFileMagicBytes(jpgBuf, 'jpg'), true);
    assert.equal(hasValidFileMagicBytes(pngBuf, 'png'), true);
    assert.equal(hasValidFileMagicBytes(webpBuf, 'webp'), true);

    assert.equal(hasValidFileMagicBytes(htmlSpoof, 'pdf'), false);
    assert.equal(hasValidFileMagicBytes(pngBuf, 'jpg'), false);
    assert.equal(hasValidFileMagicBytes(new Uint8Array([0x25, 0x50]).buffer, 'pdf'), false);
  });
});
