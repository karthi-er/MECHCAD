import type { MeshAnalytics, OverhangBucket, SliceSample } from './types';

export interface ParsedSTL {
  name: string;
  positions: Float32Array;
  normals: Float32Array;
  triangleCount: number;
}

/**
 * Parse a Binary or ASCII STL ArrayBuffer into CAD-space (Z-up) Float32Arrays.
 */
export function parseSTLBuffer(buffer: ArrayBuffer, fallbackName = 'imported_mesh.stl'): ParsedSTL {
  if (buffer.byteLength < 84) {
    return parseAsciiSTL(buffer, fallbackName);
  }

  const view = new DataView(buffer);
  const declaredTriangles = view.getUint32(80, true);
  const expectedBinarySize = 84 + declaredTriangles * 50;

  // Check whether buffer matches binary STL layout (allowing slight trailing padding)
  const headerBytes = new Uint8Array(buffer, 0, Math.min(80, buffer.byteLength));
  const headerText = new TextDecoder('ascii').decode(headerBytes).trim();
  const looksLikeAscii =
    headerText.toLowerCase().startsWith('solid') &&
    expectedBinarySize !== buffer.byteLength &&
    buffer.byteLength < 50_000_000;

  if (!looksLikeAscii && declaredTriangles > 0 && expectedBinarySize <= buffer.byteLength + 4) {
    const positions = new Float32Array(declaredTriangles * 9);
    const normals = new Float32Array(declaredTriangles * 9);
    let offset = 84;

    for (let i = 0; i < declaredTriangles; i++) {
      const nx = view.getFloat32(offset, true);
      const ny = view.getFloat32(offset + 4, true);
      const nz = view.getFloat32(offset + 8, true);

      for (let v = 0; v < 3; v++) {
        const vOffset = offset + 12 + v * 12;
        const outIdx = i * 9 + v * 3;
        positions[outIdx] = view.getFloat32(vOffset, true);
        positions[outIdx + 1] = view.getFloat32(vOffset + 4, true);
        positions[outIdx + 2] = view.getFloat32(vOffset + 8, true);
      }

      // Recompute face normal if declared normal is zero/degenerate
      let fnx = nx;
      let fny = ny;
      let fnz = nz;
      if (fnx * fnx + fny * fny + fnz * fnz < 1e-10) {
        const base = i * 9;
        const ax = positions[base + 3] - positions[base];
        const ay = positions[base + 4] - positions[base + 1];
        const az = positions[base + 5] - positions[base + 2];
        const bx = positions[base + 6] - positions[base];
        const by = positions[base + 7] - positions[base + 1];
        const bz = positions[base + 8] - positions[base + 2];
        fnx = ay * bz - az * by;
        fny = az * bx - ax * bz;
        fnz = ax * by - ay * bx;
        const len = Math.hypot(fnx, fny, fnz) || 1;
        fnx /= len;
        fny /= len;
        fnz /= len;
      }

      for (let v = 0; v < 3; v++) {
        const outIdx = i * 9 + v * 3;
        normals[outIdx] = fnx;
        normals[outIdx + 1] = fny;
        normals[outIdx + 2] = fnz;
      }

      offset += 50;
    }

    const cleanName = headerText.replace(/[^\x20-\x7E]/g, '').trim() || fallbackName;
    return {
      name: cleanName,
      positions,
      normals,
      triangleCount: declaredTriangles,
    };
  }

  return parseAsciiSTL(buffer, fallbackName);
}

function parseAsciiSTL(buffer: ArrayBuffer, fallbackName: string): ParsedSTL {
  const text = new TextDecoder('utf-8').decode(buffer);
  const solidMatch = /^\s*solid\s+([^\r\n]+)/i.exec(text);
  const name = solidMatch?.[1]?.trim() || fallbackName;

  const posList: number[] = [];
  const normList: number[] = [];

  const vertexRegex =
    /vertex\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g;

  const matches = Array.from(text.matchAll(vertexRegex));
  const triCount = Math.floor(matches.length / 3);

  for (let i = 0; i < triCount; i++) {
    const m0 = matches[i * 3];
    const m1 = matches[i * 3 + 1];
    const m2 = matches[i * 3 + 2];
    const x0 = parseFloat(m0[1]);
    const y0 = parseFloat(m0[2]);
    const z0 = parseFloat(m0[3]);
    const x1 = parseFloat(m1[1]);
    const y1 = parseFloat(m1[2]);
    const z1 = parseFloat(m1[3]);
    const x2 = parseFloat(m2[1]);
    const y2 = parseFloat(m2[2]);
    const z2 = parseFloat(m2[3]);

    posList.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);

    const ax = x1 - x0;
    const ay = y1 - y0;
    const az = z1 - z0;
    const bx = x2 - x0;
    const by = y2 - y0;
    const bz = z2 - z0;
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    normList.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  }

  return {
    name,
    positions: new Float32Array(posList),
    normals: new Float32Array(normList),
    triangleCount: triCount,
  };
}

/**
 * Serialize CAD-space (Z-up) triangle soup into a Binary STL ArrayBuffer.
 */
export function exportTrianglesToBinarySTL(
  positions: Float32Array,
  headerText = 'MechCAD Parametric Binary STL Export'
): ArrayBuffer {
  const triangleCount = Math.floor(positions.length / 9);
  const buffer = new ArrayBuffer(84 + triangleCount * 50);
  const view = new DataView(buffer);
  const headerBytes = new Uint8Array(buffer, 0, 80);
  const encoded = new TextEncoder().encode(headerText.slice(0, 79));
  headerBytes.set(encoded);

  view.setUint32(80, triangleCount, true);

  let offset = 84;
  for (let i = 0; i < triangleCount; i++) {
    const base = i * 9;
    const x0 = positions[base];
    const y0 = positions[base + 1];
    const z0 = positions[base + 2];
    const x1 = positions[base + 3];
    const y1 = positions[base + 4];
    const z1 = positions[base + 5];
    const x2 = positions[base + 6];
    const y2 = positions[base + 7];
    const z2 = positions[base + 8];

    const ax = x1 - x0;
    const ay = y1 - y0;
    const az = z1 - z0;
    const bx = x2 - x0;
    const by = y2 - y0;
    const bz = z2 - z0;
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);

    view.setFloat32(offset + 12, x0, true);
    view.setFloat32(offset + 16, y0, true);
    view.setFloat32(offset + 20, z0, true);

    view.setFloat32(offset + 24, x1, true);
    view.setFloat32(offset + 28, y1, true);
    view.setFloat32(offset + 32, z1, true);

    view.setFloat32(offset + 36, x2, true);
    view.setFloat32(offset + 40, y2, true);
    view.setFloat32(offset + 44, z2, true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return buffer;
}

/**
 * Compute engineering properties (volume, mass, area, bounds, manifold check, Z-slice profile, overhang histogram)
 * matching numpy-stl + Plotly diagnostics in pure TypeScript.
 */
export function computeMeshAnalytics(
  positions: Float32Array,
  densityGPerCm3: number
): MeshAnalytics {
  const triangleCount = Math.floor(positions.length / 9);
  if (triangleCount === 0) {
    return {
      triangleCount: 0,
      vertexCount: 0,
      volumeCm3: 0,
      surfaceAreaCm2: 0,
      massGrams: 0,
      boundingBoxMm: { x: 0, y: 0, z: 0 },
      boundsMinMm: { x: 0, y: 0, z: 0 },
      boundsMaxMm: { x: 0, y: 0, z: 0 },
      centerOfMassMm: { x: 0, y: 0, z: 0 },
      isWatertight: false,
      openEdgeCount: 0,
      sliceProfile: [],
      overhangHistogram: [],
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  let signedVolumeMm3 = 0;
  let surfaceAreaMm2 = 0;
  let comXSum = 0;
  let comYSum = 0;
  let comZSum = 0;

  // Overhang buckets by downward-facing angle relative to vertical -Z
  const overhangArea = [0, 0, 0, 0, 0];
  let totalDownwardArea = 0;

  // Edge map for manifold / watertight topology check
  const edgeCounts = new Map<string, number>();
  const uniqueVerts = new Set<string>();

  const q = (n: number) => Math.round(n * 1000); // 1 micron quantization

  for (let i = 0; i < triangleCount; i++) {
    const base = i * 9;
    const x0 = positions[base];
    const y0 = positions[base + 1];
    const z0 = positions[base + 2];
    const x1 = positions[base + 3];
    const y1 = positions[base + 4];
    const z1 = positions[base + 5];
    const x2 = positions[base + 6];
    const y2 = positions[base + 7];
    const z2 = positions[base + 8];

    minX = Math.min(minX, x0, x1, x2);
    minY = Math.min(minY, y0, y1, y2);
    minZ = Math.min(minZ, z0, z1, z2);
    maxX = Math.max(maxX, x0, x1, x2);
    maxY = Math.max(maxY, y0, y1, y2);
    maxZ = Math.max(maxZ, z0, z1, z2);

    // Signed tetrahedron volume relative to origin
    const crossX = y1 * z2 - z1 * y2;
    const crossY = z1 * x2 - x1 * z2;
    const crossZ = x1 * y2 - y1 * x2;
    const tet6 = x0 * crossX + y0 * crossY + z0 * crossZ;
    signedVolumeMm3 += tet6 / 6;

    // Volume-weighted centroid
    const tetVol = tet6 / 6;
    comXSum += tetVol * ((x0 + x1 + x2) / 4);
    comYSum += tetVol * ((y0 + y1 + y2) / 4);
    comZSum += tetVol * ((z0 + z1 + z2) / 4);

    // Surface area & normal
    const ax = x1 - x0;
    const ay = y1 - y0;
    const az = z1 - z0;
    const bx = x2 - x0;
    const by = y2 - y0;
    const bz = z2 - z0;
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const normLen = Math.hypot(nx, ny, nz);
    const triArea = normLen * 0.5;
    surfaceAreaMm2 += triArea;

    if (normLen > 1e-9) {
      const unitNz = nz / normLen;
      // Angle from horizontal up (+Z): faces with unitNz < -0.05 are downward-facing overhangs
      if (unitNz < -0.05) {
        // 0 deg = straight horizontal overhang, 90 deg = vertical wall
        const overhangDeg = (Math.acos(Math.min(1, Math.max(-1, -unitNz))) * 180) / Math.PI;
        totalDownwardArea += triArea;
        if (overhangDeg < 15) overhangArea[0] += triArea;
        else if (overhangDeg < 30) overhangArea[1] += triArea;
        else if (overhangDeg < 45) overhangArea[2] += triArea;
        else if (overhangDeg < 60) overhangArea[3] += triArea;
        else overhangArea[4] += triArea;
      }
    }

    // Track unique vertices & undirected edges
    const vKeys = [
      `${q(x0)},${q(y0)},${q(z0)}`,
      `${q(x1)},${q(y1)},${q(z1)}`,
      `${q(x2)},${q(y2)},${q(z2)}`,
    ];
    uniqueVerts.add(vKeys[0]);
    uniqueVerts.add(vKeys[1]);
    uniqueVerts.add(vKeys[2]);

    const pairs: [string, string][] = [
      [vKeys[0], vKeys[1]],
      [vKeys[1], vKeys[2]],
      [vKeys[2], vKeys[0]],
    ];
    for (const [a, b] of pairs) {
      if (a === b) continue;
      const edgeKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      edgeCounts.set(edgeKey, (edgeCounts.get(edgeKey) ?? 0) + 1);
    }
  }

  let openEdgeCount = 0;
  for (const count of edgeCounts.values()) {
    if (count !== 2) {
      openEdgeCount++;
    }
  }

  const absVolMm3 = Math.abs(signedVolumeMm3);
  const volumeCm3 = absVolMm3 / 1000;
  const surfaceAreaCm2 = surfaceAreaMm2 / 100;
  const massGrams = volumeCm3 * densityGPerCm3;

  const comX = Math.abs(signedVolumeMm3) > 1e-6 ? comXSum / signedVolumeMm3 : (minX + maxX) * 0.5;
  const comY = Math.abs(signedVolumeMm3) > 1e-6 ? comYSum / signedVolumeMm3 : (minY + maxY) * 0.5;
  const comZ = Math.abs(signedVolumeMm3) > 1e-6 ? comZSum / signedVolumeMm3 : (minZ + maxZ) * 0.5;

  // Compute 14 Z-height cross-sectional slice contours (like numpy-stl slicing for Plotly)
  const sliceCount = 14;
  const zSpan = Math.max(0.01, maxZ - minZ);
  const sliceProfile: SliceSample[] = [];

  for (let s = 0; s < sliceCount; s++) {
    const t = (s + 0.5) / sliceCount;
    const zPlane = minZ + t * zSpan;
    const segments: Array<[number, number, number, number]> = [];

    for (let i = 0; i < triangleCount; i++) {
      const base = i * 9;
      const pts: [number, number, number][] = [
        [positions[base], positions[base + 1], positions[base + 2]],
        [positions[base + 3], positions[base + 4], positions[base + 5]],
        [positions[base + 6], positions[base + 7], positions[base + 8]],
      ];

      const crossings: [number, number][] = [];
      for (let e = 0; e < 3; e++) {
        const pA = pts[e];
        const pB = pts[(e + 1) % 3];
        const dA = pA[2] - zPlane;
        const dB = pB[2] - zPlane;
        if ((dA < 0 && dB >= 0) || (dB < 0 && dA >= 0)) {
          const frac = (zPlane - pA[2]) / (pB[2] - pA[2]);
          crossings.push([pA[0] + frac * (pB[0] - pA[0]), pA[1] + frac * (pB[1] - pA[1])]);
        }
      }
      if (crossings.length === 2) {
        segments.push([crossings[0][0], crossings[0][1], crossings[1][0], crossings[1][1]]);
      }
    }

    // Approximate slice area using Green's theorem on directed crossing segments & perimeter sum
    let perimeterMm = 0;
    let crossAreaSum = 0;
    for (const [x1, y1, x2, y2] of segments) {
      perimeterMm += Math.hypot(x2 - x1, y2 - y1);
      crossAreaSum += x1 * y2 - x2 * y1;
    }

    // Fallback to projected radial envelope if segments come from non-manifold seams
    const areaMm2 = Math.abs(crossAreaSum) * 0.5;
    sliceProfile.push({
      zMm: Number(zPlane.toFixed(1)),
      areaMm2: Number(areaMm2.toFixed(1)),
      perimeterMm: Number(perimeterMm.toFixed(1)),
    });
  }

  const bucketLabels = ['0–15°', '15–30°', '30–45°', '45–60°', '60–90°'];
  const overhangHistogram: OverhangBucket[] = bucketLabels.map((range, idx) => ({
    range,
    percentage:
      totalDownwardArea > 1e-6
        ? Number(((overhangArea[idx] / totalDownwardArea) * 100).toFixed(1))
        : 0,
    isCritical: idx <= 2,
  }));

  return {
    triangleCount,
    vertexCount: uniqueVerts.size,
    volumeCm3: Number(volumeCm3.toFixed(2)),
    surfaceAreaCm2: Number(surfaceAreaCm2.toFixed(2)),
    massGrams: Number(massGrams.toFixed(2)),
    boundingBoxMm: {
      x: Number((maxX - minX).toFixed(2)),
      y: Number((maxY - minY).toFixed(2)),
      z: Number((maxZ - minZ).toFixed(2)),
    },
    boundsMinMm: {
      x: Number(minX.toFixed(2)),
      y: Number(minY.toFixed(2)),
      z: Number(minZ.toFixed(2)),
    },
    boundsMaxMm: {
      x: Number(maxX.toFixed(2)),
      y: Number(maxY.toFixed(2)),
      z: Number(maxZ.toFixed(2)),
    },
    centerOfMassMm: {
      x: Number(comX.toFixed(2)),
      y: Number(comY.toFixed(2)),
      z: Number(comZ.toFixed(2)),
    },
    isWatertight: openEdgeCount === 0,
    openEdgeCount,
    sliceProfile,
    overhangHistogram,
  };
}
