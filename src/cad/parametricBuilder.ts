import * as THREE from 'three';
import type { ParamMap, PresetId } from './types';

export interface AssemblyPartMeta {
  name: string;
  role: 'primary' | 'secondary' | 'fastener';
  explodeAxis: [number, number, number];
  explodeDistance: number;
}

/**
 * Builds composite 3-12 part mechanical CAD assemblies in CAD-space (Z-up, millimeters).
 * Each mesh carries `userData.partMeta` for exploded-view animation and material contrast.
 */
export function buildParametricCadAssembly(
  presetId: PresetId,
  params: ParamMap
): THREE.Group {
  const root = new THREE.Group();
  root.name = `cad_assembly_${presetId}`;

  if (presetId === 'flanged_coupling') {
    return buildFlangedCoupling(root, params);
  }
  if (presetId === 'spur_gear') {
    return buildSpurGear(root, params);
  }
  if (presetId === 'nema17_bracket') {
    return buildNema17Bracket(root, params);
  }
  return buildPillowBlock(root, params);
}

function makePartMesh(
  geometry: THREE.BufferGeometry,
  meta: AssemblyPartMeta
): THREE.Mesh {
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry);
  mesh.name = meta.name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.partMeta = meta;
  mesh.userData.basePosition = [0, 0, 0];
  return mesh;
}

/**
 * Helper to create a circular shape with circular hole paths in XY plane, extruded along +Z.
 */
function createAnnularExtrude(
  outerRadius: number,
  innerRadius: number,
  depth: number,
  holeSpecs: Array<{ x: number; y: number; r: number }> = [],
  bevelSize = 0.6,
  curveSegments = 48
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false);

  if (innerRadius > 0.2) {
    const bore = new THREE.Path();
    bore.absarc(0, 0, innerRadius, 0, Math.PI * 2, true);
    shape.holes.push(bore);
  }

  for (const h of holeSpecs) {
    const hole = new THREE.Path();
    hole.absarc(h.x, h.y, h.r, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1, depth - bevelSize * 2),
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments,
  });
  geo.translate(0, 0, bevelSize);
  return geo;
}

function buildFlangedCoupling(root: THREE.Group, params: ParamMap): THREE.Group {
  const flangeDia = params.flangeDiameter ?? 76;
  const hubDia = params.hubDiameter ?? 38;
  const boreDia = params.boreDiameter ?? 16;
  const totalLen = params.totalLength ?? 40;
  const boltCount = Math.round(params.boltCount ?? 6);

  const flangeR = flangeDia / 2;
  const hubR = Math.min(flangeR - 6, hubDia / 2);
  const boreR = Math.min(hubR - 3.5, boreDia / 2);
  const flangeThk = Math.max(8, Math.round(totalLen * 0.28));
  const hubLen = Math.max(8, totalLen - flangeThk);
  const boltCircleR = (flangeR + hubR) * 0.5;
  const boltHoleR = Math.max(2.4, Math.min(3.6, (flangeR - hubR) * 0.22));

  const boltPositions: Array<{ x: number; y: number; r: number }> = [];
  for (let i = 0; i < boltCount; i++) {
    const a = (i / boltCount) * Math.PI * 2;
    boltPositions.push({
      x: Math.cos(a) * boltCircleR,
      y: Math.sin(a) * boltCircleR,
      r: boltHoleR,
    });
  }

  // 1. Primary Flange Plate
  const flangeGeo = createAnnularExtrude(flangeR, boreR, flangeThk, boltPositions, 0.7, 56);
  const flangeMesh = makePartMesh(flangeGeo, {
    name: 'Flange Plate',
    role: 'primary',
    explodeAxis: [0, 0, -1],
    explodeDistance: 12,
  });
  root.add(flangeMesh);

  // 2. Machined Shaft Hub Boss (with keyway recess ring)
  const hubGeo = createAnnularExtrude(hubR, boreR, hubLen, [], 0.8, 48);
  hubGeo.translate(0, 0, flangeThk - 0.5);
  const hubMesh = makePartMesh(hubGeo, {
    name: 'Shaft Hub Boss',
    role: 'primary',
    explodeAxis: [0, 0, 1],
    explodeDistance: 10,
  });
  root.add(hubMesh);

  // 3. Chamfered Clamping Collar Ring
  const collarGeo = createAnnularExtrude(hubR + 2.2, hubR - 0.5, 4.5, [], 0.45, 48);
  collarGeo.translate(0, 0, flangeThk + hubLen * 0.45);
  const collarMesh = makePartMesh(collarGeo, {
    name: 'Clamping Collar',
    role: 'secondary',
    explodeAxis: [0, 0, 1],
    explodeDistance: 20,
  });
  root.add(collarMesh);

  // 4. Precision Shaft Key (DIN 6885 style)
  const keyW = Math.max(3, Math.round(boreR * 0.45));
  const keyGeo = new THREE.BoxGeometry(keyW, keyW * 0.9, totalLen * 0.78);
  keyGeo.translate(0, boreR + keyW * 0.25, totalLen * 0.5);
  const keyMesh = makePartMesh(keyGeo, {
    name: 'Parallel Shaft Key',
    role: 'fastener',
    explodeAxis: [0, 1, 1],
    explodeDistance: 18,
  });
  root.add(keyMesh);

  // 5..N Watertight Socket Head Cap Screws around bolt circle
  for (let i = 0; i < boltCount; i++) {
    const bp = boltPositions[i];
    const headR = boltHoleR * 1.48;
    const shankGeo = new THREE.CylinderGeometry(
      boltHoleR * 0.88,
      boltHoleR * 0.88,
      flangeThk + 4,
      18
    );
    shankGeo.rotateX(Math.PI / 2);
    shankGeo.translate(bp.x, bp.y, (flangeThk - 1) * 0.5);
    const shankMesh = makePartMesh(shankGeo, {
      name: `Socket Bolt Shank #${i + 1}`,
      role: 'fastener',
      explodeAxis: [0, 0, 1],
      explodeDistance: 22,
    });
    root.add(shankMesh);

    const headGeo = createAnnularExtrude(headR, headR * 0.45, 4.2, [], 0.35, 18);
    headGeo.translate(bp.x, bp.y, flangeThk);
    const headMesh = makePartMesh(headGeo, {
      name: `Socket Bolt Head #${i + 1}`,
      role: 'fastener',
      explodeAxis: [0, 0, 1],
      explodeDistance: 26,
    });
    root.add(headMesh);
  }

  return root;
}

function buildSpurGear(root: THREE.Group, params: ParamMap): THREE.Group {
  const teeth = Math.round(params.teethCount ?? 22);
  const m = params.moduleMm ?? 2.5;
  const faceWidth = params.faceWidth ?? 14;
  const boreDia = params.boreDiameter ?? 12;
  const hubProj = params.hubThickness ?? 8;

  const rPitch = (teeth * m) / 2;
  const rOuter = ((teeth + 2) * m) / 2;
  const rRoot = Math.max(boreDia * 0.7, ((teeth - 2.5) * m) / 2);
  const boreR = Math.min(rRoot - 4, boreDia / 2);
  const hubR = Math.max(boreR + 4.5, Math.min(rRoot * 0.56, boreR * 2.0));

  // Build involute-profile gear blank shape
  const gearShape = new THREE.Shape();
  const stepAngle = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * stepAngle;
    const a1 = a0 + stepAngle * 0.14;
    const a2 = a0 + stepAngle * 0.25;
    const a3 = a0 + stepAngle * 0.43;
    const a4 = a0 + stepAngle * 0.54;
    const a5 = a0 + stepAngle * 0.68;

    const p0x = Math.cos(a0) * rRoot;
    const p0y = Math.sin(a0) * rRoot;
    const p1x = Math.cos(a1) * rPitch;
    const p1y = Math.sin(a1) * rPitch;
    const p2x = Math.cos(a2) * rOuter;
    const p2y = Math.sin(a2) * rOuter;
    const p3x = Math.cos(a3) * rOuter;
    const p3y = Math.sin(a3) * rOuter;
    const p4x = Math.cos(a4) * rPitch;
    const p4y = Math.sin(a4) * rPitch;
    const p5x = Math.cos(a5) * rRoot;
    const p5y = Math.sin(a5) * rRoot;

    if (i === 0) gearShape.moveTo(p0x, p0y);
    else gearShape.lineTo(p0x, p0y);

    gearShape.lineTo(p1x, p1y);
    gearShape.lineTo(p2x, p2y);
    gearShape.lineTo(p3x, p3y);
    gearShape.lineTo(p4x, p4y);
    gearShape.lineTo(p5x, p5y);
  }
  gearShape.closePath();

  // Central bore with keyway notch
  const keyW = Math.max(2.5, boreR * 0.42);
  const keyD = Math.max(1.4, boreR * 0.24);
  const borePath = new THREE.Path();
  const keyAngle = Math.asin(Math.min(0.85, (keyW * 0.5) / boreR));
  borePath.absarc(0, 0, boreR, Math.PI * 0.5 + keyAngle, Math.PI * 2.5 - keyAngle, false);
  borePath.lineTo(keyW * 0.5, boreR + keyD);
  borePath.lineTo(-keyW * 0.5, boreR + keyD);
  borePath.closePath();
  gearShape.holes.push(borePath);

  // Lightening circular pockets if radial span allows
  const webMidR = (hubR + rRoot) * 0.5;
  const pocketR = Math.min(4.8, (rRoot - hubR) * 0.28);
  if (pocketR >= 2.2) {
    const pocketCount = 5;
    for (let i = 0; i < pocketCount; i++) {
      const a = (i / pocketCount) * Math.PI * 2;
      const hole = new THREE.Path();
      hole.absarc(Math.cos(a) * webMidR, Math.sin(a) * webMidR, pocketR, 0, Math.PI * 2, true);
      gearShape.holes.push(hole);
    }
  }

  // 1. Main Toothed Gear Wheel
  const gearGeo = new THREE.ExtrudeGeometry(gearShape, {
    depth: Math.max(2, faceWidth - 0.8),
    bevelEnabled: true,
    bevelThickness: 0.4,
    bevelSize: 0.35,
    bevelSegments: 2,
    curveSegments: 16,
  });
  gearGeo.translate(0, 0, 0.4);
  const gearMesh = makePartMesh(gearGeo, {
    name: 'Involute Gear Blank',
    role: 'primary',
    explodeAxis: [0, 0, 0],
    explodeDistance: 0,
  });
  root.add(gearMesh);

  // 2. Stepped Hub Boss
  const hubGeo = createAnnularExtrude(hubR, boreR, hubProj, [], 0.5, 40);
  hubGeo.translate(0, 0, faceWidth - 0.3);
  const hubMesh = makePartMesh(hubGeo, {
    name: 'Keyed Hub Boss',
    role: 'secondary',
    explodeAxis: [0, 0, 1],
    explodeDistance: 14,
  });
  root.add(hubMesh);

  // 3. Retaining Lock Ring
  const ringGeo = createAnnularExtrude(hubR * 0.88, boreR + 0.4, 2.5, [], 0.25, 36);
  ringGeo.translate(0, 0, faceWidth + hubProj - 0.2);
  const ringMesh = makePartMesh(ringGeo, {
    name: 'Retaining Collar',
    role: 'fastener',
    explodeAxis: [0, 0, 1],
    explodeDistance: 24,
  });
  root.add(ringMesh);

  // 4. Radial M4 Set Screw
  const setScrewGeo = new THREE.CylinderGeometry(1.8, 1.8, Math.max(4, hubR - boreR + 1.5), 14);
  setScrewGeo.translate(0, (hubR + boreR) * 0.5, faceWidth + hubProj * 0.5);
  const setScrewMesh = makePartMesh(setScrewGeo, {
    name: 'M4 Grub Screw',
    role: 'fastener',
    explodeAxis: [0, 1, 0],
    explodeDistance: 16,
  });
  root.add(setScrewMesh);

  return root;
}

function buildNema17Bracket(root: THREE.Group, params: ParamMap): THREE.Group {
  const thk = params.plateThickness ?? 5;
  const baseLen = params.baseLength ?? 56;
  const width = params.faceWidth ?? 48;
  const gussetH = params.gussetHeight ?? 30;
  const slotLen = params.slotLength ?? 12;
  const faceHeight = 46;

  // 1. Slotted Horizontal Base Plate (with two oblong mounting slots)
  const baseShape = new THREE.Shape();
  const hw = width / 2;
  const rCorner = 3.5;
  baseShape.moveTo(-hw + rCorner, 0);
  baseShape.lineTo(hw - rCorner, 0);
  baseShape.quadraticCurveTo(hw, 0, hw, rCorner);
  baseShape.lineTo(hw, baseLen - rCorner);
  baseShape.quadraticCurveTo(hw, baseLen, hw - rCorner, baseLen);
  baseShape.lineTo(-hw + rCorner, baseLen);
  baseShape.quadraticCurveTo(-hw, baseLen, -hw, baseLen - rCorner);
  baseShape.lineTo(-hw, rCorner);
  baseShape.quadraticCurveTo(-hw, 0, -hw + rCorner, 0);

  const slotR = 2.4;
  const slotCenterY = baseLen * 0.62;
  const halfSlot = Math.max(1.5, (slotLen - slotR * 2) * 0.5);
  for (const sx of [-hw * 0.66, hw * 0.66]) {
    const slot = new THREE.Path();
    slot.absarc(sx, slotCenterY + halfSlot, slotR, 0, Math.PI, false);
    slot.absarc(sx, slotCenterY - halfSlot, slotR, Math.PI, Math.PI * 2, false);
    slot.closePath();
    baseShape.holes.push(slot);
  }

  const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: Math.max(1.5, thk - 0.6),
    bevelEnabled: true,
    bevelThickness: 0.3,
    bevelSize: 0.3,
    bevelSegments: 2,
    curveSegments: 24,
  });
  baseGeo.translate(0, 0, 0.3);
  const baseMesh = makePartMesh(baseGeo, {
    name: 'Slotted Mounting Base',
    role: 'primary',
    explodeAxis: [0, 0, -1],
    explodeDistance: 10,
  });
  root.add(baseMesh);

  // 2. Vertical NEMA-17 Faceplate (XY shape rotated upright on XZ plane)
  const faceShape = new THREE.Shape();
  faceShape.moveTo(-hw, 0);
  faceShape.lineTo(hw, 0);
  faceShape.lineTo(hw, faceHeight - rCorner);
  faceShape.quadraticCurveTo(hw, faceHeight, hw - rCorner, faceHeight);
  faceShape.lineTo(-hw + rCorner, faceHeight);
  faceShape.quadraticCurveTo(-hw, faceHeight, -hw, faceHeight - rCorner);
  faceShape.closePath();

  const centerZ = 25;
  const pilotHole = new THREE.Path();
  pilotHole.absarc(0, centerZ, 11.2, 0, Math.PI * 2, true);
  faceShape.holes.push(pilotHole);

  const m3Coords: [number, number][] = [
    [-15.5, centerZ + 15.5],
    [15.5, centerZ + 15.5],
    [-15.5, centerZ - 15.5],
    [15.5, centerZ - 15.5],
  ];
  for (const [mx, mz] of m3Coords) {
    const m3 = new THREE.Path();
    m3.absarc(mx, mz, 1.75, 0, Math.PI * 2, true);
    faceShape.holes.push(m3);
  }

  const faceGeo = new THREE.ExtrudeGeometry(faceShape, {
    depth: Math.max(1.5, thk - 0.6),
    bevelEnabled: true,
    bevelThickness: 0.3,
    bevelSize: 0.3,
    bevelSegments: 2,
    curveSegments: 32,
  });
  faceGeo.rotateX(Math.PI / 2);
  faceGeo.translate(0, thk - 0.3, 0);
  const faceMesh = makePartMesh(faceGeo, {
    name: 'NEMA-17 Faceplate',
    role: 'primary',
    explodeAxis: [0, -1, 0],
    explodeDistance: 12,
  });
  root.add(faceMesh);

  // 3 & 4. Stiffening Triangular Gusset Ribs (Left & Right)
  const ribShape = new THREE.Shape();
  const ribReach = Math.max(14, baseLen - thk - 4);
  ribShape.moveTo(0, 0);
  ribShape.lineTo(ribReach, 0);
  ribShape.lineTo(0, gussetH);
  ribShape.closePath();

  for (const [idx, rx] of [-hw + 1, hw - thk - 1].entries()) {
    const ribGeo = new THREE.ExtrudeGeometry(ribShape, {
      depth: Math.max(2.5, thk * 0.8),
      bevelEnabled: true,
      bevelThickness: 0.25,
      bevelSize: 0.25,
      bevelSegments: 1,
    });
    // Map rib 2D (+X = Y_cad, +Y = Z_cad) into CAD coords
    ribGeo.rotateY(-Math.PI / 2);
    ribGeo.rotateX(Math.PI / 2);
    ribGeo.translate(rx + thk * 0.8, thk - 0.2, thk - 0.2);
    const ribMesh = makePartMesh(ribGeo, {
      name: idx === 0 ? 'Left Stiffener Gusset' : 'Right Stiffener Gusset',
      role: 'secondary',
      explodeAxis: [idx === 0 ? -1 : 1, 0, 1],
      explodeDistance: 14,
    });
    root.add(ribMesh);
  }

  // 5..8. Four M3 Socket Head Screws on faceplate
  for (let i = 0; i < m3Coords.length; i++) {
    const [mx, mz] = m3Coords[i];
    const screwGeo = new THREE.CylinderGeometry(2.6, 2.6, 3.2, 16);
    screwGeo.translate(mx, -1.6, mz);
    const screwMesh = makePartMesh(screwGeo, {
      name: `M3 Motor Screw #${i + 1}`,
      role: 'fastener',
      explodeAxis: [0, -1, 0],
      explodeDistance: 24,
    });
    root.add(screwMesh);
  }

  return root;
}

function buildPillowBlock(root: THREE.Group, params: ParamMap): THREE.Group {
  const bearingOD = params.bearingOD ?? 36;
  const shaftDia = params.shaftDiameter ?? 15;
  const housingW = params.housingWidth ?? 26;
  const centerH = params.centerHeight ?? 34;
  const boltSpan = params.boltSpacing ?? 86;

  const baseLen = boltSpan + 28;
  const baseThk = 10;
  const outerArchR = bearingOD * 0.72;
  const bearingR = bearingOD * 0.5;
  const shaftR = Math.min(bearingR - 4, shaftDia * 0.5);

  // 1. Mounting Base Plate with oval bolt slots
  const baseShape = new THREE.Shape();
  const hx = baseLen * 0.5;
  const hy = housingW * 0.5;
  const rC = 4;
  baseShape.moveTo(-hx + rC, -hy);
  baseShape.lineTo(hx - rC, -hy);
  baseShape.quadraticCurveTo(hx, -hy, hx, -hy + rC);
  baseShape.lineTo(hx, hy - rC);
  baseShape.quadraticCurveTo(hx, hy, hx - rC, hy);
  baseShape.lineTo(-hx + rC, hy);
  baseShape.quadraticCurveTo(-hx, hy, -hx, hy - rC);
  baseShape.lineTo(-hx, -hy + rC);
  baseShape.quadraticCurveTo(-hx, -hy, -hx + rC, -hy);

  for (const sx of [-boltSpan * 0.5, boltSpan * 0.5]) {
    const slot = new THREE.Path();
    slot.absarc(sx - 3, 0, 3.8, Math.PI * 0.5, Math.PI * 1.5, false);
    slot.absarc(sx + 3, 0, 3.8, Math.PI * 1.5, Math.PI * 2.5, false);
    slot.closePath();
    baseShape.holes.push(slot);
  }

  const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: baseThk - 0.8,
    bevelEnabled: true,
    bevelThickness: 0.4,
    bevelSize: 0.4,
    bevelSegments: 2,
    curveSegments: 20,
  });
  baseGeo.translate(0, 0, 0.4);
  const baseMesh = makePartMesh(baseGeo, {
    name: 'Mounting Baseplate',
    role: 'primary',
    explodeAxis: [0, 0, -1],
    explodeDistance: 10,
  });
  root.add(baseMesh);

  // 2. Arched Bearing Housing Saddle
  const archShape = new THREE.Shape();
  archShape.moveTo(-outerArchR * 1.15, baseThk - 1);
  archShape.lineTo(outerArchR * 1.15, baseThk - 1);
  archShape.lineTo(outerArchR, centerH);
  archShape.absarc(0, centerH, outerArchR, 0, Math.PI, false);
  archShape.lineTo(-outerArchR * 1.15, baseThk - 1);
  archShape.closePath();

  const seatHole = new THREE.Path();
  seatHole.absarc(0, centerH, bearingR, 0, Math.PI * 2, true);
  archShape.holes.push(seatHole);

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: housingW - 1.2,
    bevelEnabled: true,
    bevelThickness: 0.6,
    bevelSize: 0.5,
    bevelSegments: 2,
    curveSegments: 36,
  });
  archGeo.rotateX(Math.PI / 2);
  archGeo.translate(0, housingW * 0.5 - 0.6, 0);
  const archMesh = makePartMesh(archGeo, {
    name: 'Bearing Housing Arch',
    role: 'primary',
    explodeAxis: [0, 0, 0],
    explodeDistance: 0,
  });
  root.add(archMesh);

  // 3. Outer Bearing Race Cartridge
  const outerRaceGeo = createAnnularExtrude(
    bearingR - 0.2,
    (bearingR + shaftR) * 0.5 + 1.5,
    housingW * 0.62,
    [],
    0.4,
    36
  );
  outerRaceGeo.rotateX(Math.PI / 2);
  outerRaceGeo.translate(0, housingW * 0.31, centerH);
  const outerRaceMesh = makePartMesh(outerRaceGeo, {
    name: 'Outer Bearing Race',
    role: 'secondary',
    explodeAxis: [0, 1, 0],
    explodeDistance: 16,
  });
  root.add(outerRaceMesh);

  // 4. Inner Shaft Sleeve Race
  const innerRaceGeo = createAnnularExtrude(
    (bearingR + shaftR) * 0.5 - 1.5,
    shaftR,
    housingW * 0.72,
    [],
    0.35,
    36
  );
  innerRaceGeo.rotateX(Math.PI / 2);
  innerRaceGeo.translate(0, housingW * 0.36, centerH);
  const innerRaceMesh = makePartMesh(innerRaceGeo, {
    name: 'Inner Shaft Collar',
    role: 'secondary',
    explodeAxis: [0, -1, 0],
    explodeDistance: 18,
  });
  root.add(innerRaceMesh);

  // 5. Bearing Ball Ring (8 steel balls)
  const ballOrbitR = (bearingR + shaftR) * 0.5;
  const ballR = Math.max(1.8, (bearingR - shaftR) * 0.24);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ballGeo = new THREE.SphereGeometry(ballR, 14, 14);
    ballGeo.translate(Math.cos(a) * ballOrbitR, 0, centerH + Math.sin(a) * ballOrbitR);
    const ballMesh = makePartMesh(ballGeo, {
      name: `Ball Element #${i + 1}`,
      role: 'fastener',
      explodeAxis: [0, 1, 0],
      explodeDistance: 24,
    });
    root.add(ballMesh);
  }

  // 6. Top Brass Grease Fitting Boss (watertight stepped cylinder)
  const greaseGeo = new THREE.CylinderGeometry(2.4, 3.6, 5.2, 18);
  greaseGeo.rotateX(Math.PI / 2);
  greaseGeo.translate(0, 0, centerH + outerArchR + 2.0);
  const greaseMesh = makePartMesh(greaseGeo, {
    name: 'Lubrication Nipple',
    role: 'fastener',
    explodeAxis: [0, 0, 1],
    explodeDistance: 14,
  });
  root.add(greaseMesh);

  return root;
}

/**
 * Extracts all triangles from a CAD assembly in CAD-space (Z-up, assembled state)
 * so STL export and mesh analytics always compute exact, un-exploded solid properties.
 */
export function extractCadTriangles(cadGroup: THREE.Group): Float32Array {
  cadGroup.updateMatrixWorld(true);
  const chunks: Float32Array[] = [];
  let totalFloats = 0;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();

  cadGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geo = obj.geometry;
    if (!(geo instanceof THREE.BufferGeometry)) return;
    const pos = geo.getAttribute('position');
    if (!pos) return;

    // Apply mesh's local matrix (not exploded offset, since base geometry already encodes assembled placement)
    const idx = geo.getIndex();
    if (idx) {
      const count = idx.count;
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 3) {
        const a = idx.getX(i);
        const b = idx.getX(i + 1);
        const c = idx.getX(i + 2);
        vA.fromBufferAttribute(pos, a);
        vB.fromBufferAttribute(pos, b);
        vC.fromBufferAttribute(pos, c);
        arr[i * 3] = vA.x;
        arr[i * 3 + 1] = vA.y;
        arr[i * 3 + 2] = vA.z;
        arr[i * 3 + 3] = vB.x;
        arr[i * 3 + 4] = vB.y;
        arr[i * 3 + 5] = vB.z;
        arr[i * 3 + 6] = vC.x;
        arr[i * 3 + 7] = vC.y;
        arr[i * 3 + 8] = vC.z;
      }
      chunks.push(arr);
      totalFloats += arr.length;
    } else {
      const count = pos.count;
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        vA.fromBufferAttribute(pos, i);
        arr[i * 3] = vA.x;
        arr[i * 3 + 1] = vA.y;
        arr[i * 3 + 2] = vA.z;
      }
      chunks.push(arr);
      totalFloats += arr.length;
    }
  });

  const result = new Float32Array(totalFloats);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}
