// Lectura de facturas de luz y cálculo de la comparativa (public/factura.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerFactura, calcular, numeroES, limpiarTarifas, faltaParaCalcular } from '../public/factura.js';

const FACTURA = `
Comercializadora: Iberdrola Clientes S.A.U.
FACTURA DE ELECTRICIDAD
Titular: MARIA LOPEZ GARCIA NIF 12345678Z
CUPS: ES0021 0000 1234 5678 AB 1F
Peaje de acceso: 2.0TD
Periodo de facturación: 01/10/2026 - 31/10/2026 (30 días)
Potencia contratada P1 (punta): 4,600 kW
Potencia contratada P2 (valle): 4,600 kW
Término de potencia P1 4,600 kW x 30 días x 0,089 €/kW día 12,28 €
Término de potencia P2 4,600 kW x 30 días x 0,034 €/kW día 4,69 €
Energía consumida P1 punta 95 kWh x 0,165 €/kWh 15,68 €
Energía consumida P2 llano 88 kWh x 0,165 €/kWh 14,52 €
Energía consumida P3 valle 127 kWh x 0,165 €/kWh 20,96 €
Impuesto eléctrico 5,11269632% 3,48 €
Alquiler de equipos de medida 30 días x 0,026630 €/día 0,80 €
IVA 21% 15,49 €
TOTAL A PAGAR 1.123,45 €
`;

test('números en formato español', () => {
  assert.equal(numeroES('1.234,56'), 1234.56);
  assert.equal(numeroES('4,6'), 4.6);
  assert.equal(numeroES('4.600', { miles: false }), 4.6);
  assert.equal(numeroES('1.250'), 1250);
  assert.equal(numeroES('95'), 95);
});

test('lee los datos de una factura', () => {
  const { datos, faltan } = leerFactura(FACTURA);
  assert.equal(datos.cups, 'ES0021000012345678AB1F');
  assert.equal(datos.comercializadora, 'Iberdrola');
  assert.equal(datos.tarifa_acceso, '2.0TD');
  assert.equal(datos.titular, 'MARIA LOPEZ GARCIA');
  assert.equal(datos.dias, 30);
  assert.deepEqual(datos.potencia, [4.6, 4.6]);
  assert.deepEqual(datos.consumo, [95, 88, 127]);
  assert.equal(datos.total, 1123.45);
  assert.equal(datos.alquiler, 0.8);
  assert.deepEqual(faltan, []);
});

test('lo que no encuentra queda vacío y se avisa (no se inventa)', () => {
  const { datos, faltan } = leerFactura('Factura de luz\nConsumo total: 310 kWh\n');
  assert.deepEqual(datos.consumo, [310, 0, 0]);
  assert.equal(datos.soloTotal, true);
  assert.equal(datos.total, null);
  assert.ok(faltan.includes('la potencia contratada'));
  assert.ok(faltan.includes('el importe total'));
  assert.deepEqual(faltaParaCalcular(datos), ['días facturados', 'potencia contratada']);
});

test('calcula la factura con otra tarifa y el ahorro', () => {
  const datos = { dias: 30, potencia: [4.6, 4.6], consumo: [95, 88, 127], total: 90, alquiler: 0.8 };
  const tarifa = { potencia: [0.08, 0.03], energia: [0.12, 0.12, 0.12], cuota_mes: 0 };
  const r = calcular(datos, tarifa);
  // potencia: 4,6·0,08·30 + 4,6·0,03·30 = 11,04 + 4,14 = 15,18 · energía: 310·0,12 = 37,2
  assert.equal(r.potencia, 15.18);
  assert.equal(r.energia, 37.2);
  assert.equal(r.impuestoElectrico, 2.68); // 52,38 · 5,1127 %
  assert.equal(r.contador, 0.8);
  const base = 15.18 + 37.2 + 2.678045 + 0.8;
  assert.equal(r.total, Math.round(base * 1.21 * 100) / 100);
  assert.equal(r.ahorro, Math.round((90 - base * 1.21) * 100) / 100);
  assert.equal(r.ahorroAnual, Math.round(((90 - base * 1.21) * 365) / 30 * 100) / 100);
  assert.ok(r.ahorroPct > 0.2 && r.ahorroPct < 0.25);
});

test('las tarifas se validan al guardarlas', () => {
  const [t] = limpiarTarifas([{ nombre: ' Mi tarifa ', potencia: ['0,08'], energia: [0.12], cuota_mes: '' }]);
  assert.deepEqual(t.potencia, [0.08, 0.08]);
  assert.deepEqual(t.energia, [0.12, 0.12, 0.12]);
  assert.equal(t.nombre, 'Mi tarifa');
  assert.throws(() => limpiarTarifas([{ nombre: '', potencia: [1], energia: [1] }]), /nombre/);
  assert.throws(() => limpiarTarifas([{ nombre: 'x', potencia: [-1], energia: [1] }]), /no válido/);
});
