import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  parseSTLBuffer,
  exportTrianglesToBinarySTL,
  computeMeshAnalytics,
} from './stlEngine';
import { generateCadQueryScript } from './cadqueryGenerator';
import { buildParametricCadAssembly, extractCadTriangles } from './parametricBuilder';
import { getDefaultParams } from './types';

function makeUnitCubeTriangles(sizeMm = 10): Float32Array {
  const geo = new THREE.BoxGeometry(sizeMm, sizeMm, sizeMm);
  const nonIndexed = geo.toNonIndexed();
  const pos = nonIndexed.getAttribute('position');
  return new Float32Array(pos.array);
}

test('computeMeshAnalytics calculates exact volume, area, bounds, and watertight status for a 10mm cube', () => {
  const tris = makeUnitCubeTriangles(10);
  const analytics = computeMeshAnalytics(tris, 2.7); // 2.7 g/cm³ aluminum

  assert.equal(analytics.triangleCount, 12);
  assert.ok(Math.abs(analytics.volumeCm3 - 1.0) < 0.01, `Expected 1.0 cm³, got ${analytics.volumeCm3}`);
  assert.ok(Math.abs(analytics.surfaceAreaCm2 - 6.0) < 0.01, `Expected 6.0 cm², got ${analytics.surfaceAreaCm2}`);
  assert.ok(Math.abs(analytics.massGrams - 2.7) < 0.02, `Expected 2.7 g, got ${analytics.massGrams}`);
  assert.deepEqual(analytics.boundingBoxMm, { x: 10, y: 10, z: 10 });
  assert.equal(analytics.isWatertight, true);
  assert.equal(analytics.openEdgeCount, 0);
  assert.equal(analytics.sliceProfile.length, 14);
});

test('exportTrianglesToBinarySTL and parseSTLBuffer round-trip accurately', () => {
  const tris = makeUnitCubeTriangles(20);
  const stlBuffer = exportTrianglesToBinarySTL(tris, 'UnitCube20mm');
  assert.equal(stlBuffer.byteLength, 84 + 12 * 50);

  const parsed = parseSTLBuffer(stlBuffer);
  assert.equal(parsed.triangleCount, 12);
  assert.equal(parsed.name, 'UnitCube20mm');

  const analytics = computeMeshAnalytics(parsed.positions, 1.0);
  assert.ok(Math.abs(analytics.volumeCm3 - 8.0) < 0.01);
  assert.equal(analytics.isWatertight, true);
});

test('parseSTLBuffer parses ASCII STL files accurately', () => {
  const asciiStl = `solid tetra
  facet normal 0 0 -1
    outer loop
      vertex 0 0 0
      vertex 10 0 0
      vertex 0 10 0
    endloop
  endfacet
  facet normal 0 -1 0
    outer loop
      vertex 0 0 0
      vertex 0 0 10
      vertex 10 0 0
    endloop
  endfacet
  facet normal -1 0 0
    outer loop
      vertex 0 0 0
      vertex 0 10 0
      vertex 0 0 10
    endloop
  endfacet
  facet normal 0.577 0.577 0.577
    outer loop
      vertex 10 0 0
      vertex 0 0 10
      vertex 0 10 0
    endloop
  endfacet
endsolid tetra`;

  const buf = new TextEncoder().encode(asciiStl).buffer;
  const parsed = parseSTLBuffer(buf);
  assert.equal(parsed.name, 'tetra');
  assert.equal(parsed.triangleCount, 4);

  const analytics = computeMeshAnalytics(parsed.positions, 1.0);
  // Volume of right tetrahedron (1/6 * 10 * 10 * 10) = 166.67 mm³ = 0.17 cm³
  assert.ok(Math.abs(analytics.volumeCm3 - 0.17) < 0.02);
  assert.equal(analytics.isWatertight, true);
});

test('parametric CAD presets build multi-part assemblies and extract valid CAD triangles', () => {
  for (const presetId of ['flanged_coupling', 'spur_gear', 'nema17_bracket', 'pillow_block'] as const) {
    const params = getDefaultParams(presetId);
    const group = buildParametricCadAssembly(presetId, params);
    assert.ok(group.children.length >= 3, `${presetId} should have >= 3 distinct CAD parts`);

    const tris = extractCadTriangles(group);
    assert.ok(tris.length > 90, `${presetId} should produce valid triangle geometry`);

    const analytics = computeMeshAnalytics(tris, 2.7);
    assert.ok(analytics.volumeCm3 > 1, `${presetId} volume should be > 1 cm³`);
    assert.ok(analytics.boundingBoxMm.x > 10 && analytics.boundingBoxMm.y > 10 && analytics.boundingBoxMm.z > 5);
    assert.equal(analytics.isWatertight, true, `${presetId} must be watertight (got ${analytics.openEdgeCount} open edges)`);
  }
});

test('generateCadQueryScript reflects live parameters and selected material', () => {
  const script = generateCadQueryScript(
    'spur_gear',
    { teethCount: 28, moduleMm: 3, faceWidth: 16, boreDiameter: 14, hubThickness: 10 },
    'brass_c360'
  );
  assert.ok(script.includes('teeth_count = 28'));
  assert.ok(script.includes('module_mm = 3'));
  assert.ok(script.includes('Brass C360'));
  assert.ok(script.includes('cq.exporters.export'));
});
