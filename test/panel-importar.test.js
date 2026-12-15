import './_preparar.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { iniciarDb, getDb } from '../src/db.js';
import { limpiarCacheAjustes } from '../src/ajustes.js';
import { wilson, poissonAlMenos, poissonCuantil, calcularPanel, registrarActividad } from '../src/stats.js';
import { importar, leerCsv, leerVcf, parsearFecha, exportarCsv } from '../src/importar.js';
import { fechaLocal, sumarDias } from '../src/time.js';

const T0 = Date.UTC(2026, 11, 15, 10, 0);

beforeEach(() => {
  iniciarDb(':memory:');
  limpiarCacheAjustes();
});

test('estadística: Wilson y Poisson', () => {
  const w = wilson(3, 10);
  assert.ok(w.lo < 0.3 && w.hi > 0.3 && w.lo > 0 && w.hi < 1);
  assert.equal(wilson(0, 0).p, null);
  assert.ok(Math.abs(poissonAlMenos(1, 2) - (1 - Math.exp(-2))) < 1e-12);
  assert.equal(poissonAlMenos(0, 5), 1);
  assert.equal(poissonAlMenos(3, 0), 0);
  assert.equal(poissonCuantil(0.5, 0), 0);
  assert.ok(poissonCuantil(0.9, 10) >= 13 && poissonCuantil(0.9, 10) <= 15);
});

test('panel con actividad', () => {
  const hoy = fechaLocal(T0);
  for (let i = 0; i < 20; i++) registrarActividad({ tipo: 'visita', fecha: sumarDias(hoy, -(i % 10)) }, T0);
  for (let i = 0; i < 8; i++) registrarActividad({ tipo: 'factura', fecha: sumarDias(hoy, -(i % 10)) }, T0);
  for (let i = 0; i < 4; i++) registrarActividad({ tipo: 'contrato', fecha: sumarDias(hoy, -i), importe: 100 }, T0);
  const p = calcularPanel(T0);
  assert.equal(p.actividad.hoy.visita, 2);
  assert.equal(p.conversion.visita_factura.p, 8 / 20);
  assert.equal(p.conversion.factura_contrato.p, 4 / 8);
  assert.ok(p.prevision.esperados >= p.actividad.mes.contrato);
  assert.ok(p.prevision.probObjetivo >= 0 && p.prevision.probObjetivo <= 1);
  assert.equal(p.serieSemanal.length, 8);
  assert.ok(p.prevision.comisionEsperada > 0);
  assert.ok(p.prevision.visitasNecesarias > 0);
});

test('panel vacío no falla', () => {
  const p = calcularPanel(T0);
  assert.equal(p.conversion.visita_contrato.p, null);
  assert.equal(p.prevision.visitasNecesarias, null);
  assert.equal(p.base.elegibles, 0);
});

test('CSV con punto y coma, cabeceras en español y fechas', () => {
  const csv = '﻿Nombre;Teléfono;Lista;Último contacto;Notas\n"García, Ana";600 11 22 33;Seguimiento;01/08/2026;vino por Juan\nPepe;+34 611223344;cliente;2026-11-30;\nMalo;123;;;';
  const filas = leerCsv(csv);
  assert.equal(filas.length, 3);
  assert.equal(filas[0].nombre, 'García, Ana');
  const r = importar({ formato: 'csv', contenido: csv }, T0);
  assert.equal(r.creados, 2);
  assert.equal(r.invalidos, 1);
  const ana = getDb().prepare("SELECT * FROM contactos WHERE telefono = '34600112233'").get();
  assert.equal(ana.lista, 'posible', 'importar nunca arranca seguimientos automáticos');
  assert.equal(fechaLocal(ana.ultimo_contacto), '2026-08-01');
  assert.equal(getDb().prepare("SELECT lista FROM contactos WHERE telefono = '34611223344'").get().lista, 'cliente');
  // Reimportar no duplica
  const r2 = importar({ formato: 'csv', contenido: csv }, T0);
  assert.equal(r2.creados, 0);
  assert.equal(r2.actualizados, 2);
  assert.match(exportarCsv(), /García, Ana/);
});

test('vCard exportada del móvil', () => {
  const vcf = [
    'BEGIN:VCARD', 'VERSION:3.0', 'N:López;Carmen;;;', 'FN:Carmen López', 'TEL;TYPE=HOME:912345678', 'TEL;TYPE=CELL:+34 677 88 99 00', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:2.1', 'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:;Jos=C3=A9;;;', 'TEL;CELL:688112233', 'END:VCARD',
  ].join('\r\n');
  const filas = leerVcf(vcf);
  assert.equal(filas.length, 2);
  assert.equal(filas[0].nombre, 'Carmen López');
  assert.equal(filas[0].telefono, '+34 677 88 99 00');
  assert.equal(filas[1].nombre, 'José');
  const r = importar({ formato: 'vcf', contenido: vcf }, T0);
  assert.equal(r.creados, 2);
});

test('fechas de importación', () => {
  assert.equal(fechaLocal(parsearFecha('5/3/26')), '2026-03-05');
  assert.equal(parsearFecha('mañana'), null);
});

test('editar plantillas conserva los ids (las tareas pendientes no pierden su plantilla)', async () => {
  const { guardarPlantillas, plantillasDe } = await import('../src/plantillas.js');
  const antes = plantillasDe('seguimiento').map((p) => p.id);
  const nuevas = guardarPlantillas('seguimiento', [{ texto: 'Uno {nombre}', api_nombre: 'Seg-Uno!' }, { texto: 'Dos' }, { texto: '' }]);
  assert.equal(nuevas.length, 2);
  assert.deepEqual(nuevas.map((p) => p.id), antes.slice(0, 2));
  assert.equal(nuevas[0].api_nombre, 'seguno');
  assert.throws(() => guardarPlantillas('seguimiento', []), /al menos un mensaje/);
});
