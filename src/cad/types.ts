export type PresetId =
  | 'flanged_coupling'
  | 'spur_gear'
  | 'nema17_bracket'
  | 'pillow_block'
  | 'custom_stl';

export type MaterialId =
  | 'aluminum_6061'
  | 'stainless_304'
  | 'brass_c360'
  | 'nylon_pa12';

export type RenderMode = 'pbr' | 'wireframe' | 'xray' | 'normals';

export type CameraPreset = 'iso' | 'top' | 'front' | 'right';

export type WorkspaceTab = 'viewport' | 'analysis' | 'script' | 'setup';

export interface MaterialSpec {
  id: MaterialId;
  name: string;
  alloy: string;
  densityGPerCm3: number;
  colorHex: string;
  accentHex: string;
  metalness: number;
  roughness: number;
  swatchCss: string;
}

export const MATERIALS: Record<MaterialId, MaterialSpec> = {
  aluminum_6061: {
    id: 'aluminum_6061',
    name: 'Aluminum 6061-T6',
    alloy: '6061-T6 Machined',
    densityGPerCm3: 2.7,
    colorHex: '#cfd6df',
    accentHex: '#6c7a89',
    metalness: 0.88,
    roughness: 0.24,
    swatchCss: 'linear-gradient(135deg, #e2e8f0 0%, #94a3b8 100%)',
  },
  stainless_304: {
    id: 'stainless_304',
    name: 'Stainless 304',
    alloy: '304 Brushed Steel',
    densityGPerCm3: 7.93,
    colorHex: '#aeb8c4',
    accentHex: '#3e4c5e',
    metalness: 0.94,
    roughness: 0.19,
    swatchCss: 'linear-gradient(135deg, #cbd5e1 0%, #475569 100%)',
  },
  brass_c360: {
    id: 'brass_c360',
    name: 'Brass C360',
    alloy: 'C360 Free-Machining',
    densityGPerCm3: 8.5,
    colorHex: '#d7af5f',
    accentHex: '#8d6b28',
    metalness: 0.92,
    roughness: 0.2,
    swatchCss: 'linear-gradient(135deg, #f3d58d 0%, #b0832a 100%)',
  },
  nylon_pa12: {
    id: 'nylon_pa12',
    name: 'Nylon PA12',
    alloy: 'SLS Sintered Polymer',
    densityGPerCm3: 1.01,
    colorHex: '#374151',
    accentHex: '#9ca3af',
    metalness: 0.06,
    roughness: 0.72,
    swatchCss: 'linear-gradient(135deg, #4b5563 0%, #1f2937 100%)',
  },
};

export interface ParameterDef {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export interface PresetConfig {
  id: PresetId;
  name: string;
  category: string;
  summary: string;
  parameters: ParameterDef[];
}

export const PRESETS: PresetConfig[] = [
  {
    id: 'flanged_coupling',
    name: 'Flanged Shaft Coupling',
    category: 'Power Transmission',
    summary: 'Rigid keyed shaft coupling with bolt circle and chamfered hub',
    parameters: [
      { key: 'flangeDiameter', label: 'Flange Diameter', unit: 'mm', min: 48, max: 110, step: 2, defaultValue: 76 },
      { key: 'hubDiameter', label: 'Hub Diameter', unit: 'mm', min: 26, max: 56, step: 2, defaultValue: 38 },
      { key: 'boreDiameter', label: 'Shaft Bore', unit: 'mm', min: 8, max: 24, step: 1, defaultValue: 16 },
      { key: 'totalLength', label: 'Total Length', unit: 'mm', min: 24, max: 64, step: 2, defaultValue: 40 },
      { key: 'boltCount', label: 'Bolt Count', unit: 'pcs', min: 4, max: 8, step: 2, defaultValue: 6 },
    ],
  },
  {
    id: 'spur_gear',
    name: 'Involute Spur Gear',
    category: 'Gearing',
    summary: 'Precision involute gear with lightening web and keyed hub boss',
    parameters: [
      { key: 'teethCount', label: 'Teeth Count', unit: 'T', min: 14, max: 36, step: 1, defaultValue: 22 },
      { key: 'moduleMm', label: 'Module (m)', unit: 'mm', min: 1.5, max: 4.0, step: 0.25, defaultValue: 2.5 },
      { key: 'faceWidth', label: 'Face Width', unit: 'mm', min: 8, max: 26, step: 1, defaultValue: 14 },
      { key: 'boreDiameter', label: 'Bore Diameter', unit: 'mm', min: 8, max: 22, step: 1, defaultValue: 12 },
      { key: 'hubThickness', label: 'Hub Projection', unit: 'mm', min: 4, max: 16, step: 1, defaultValue: 8 },
    ],
  },
  {
    id: 'nema17_bracket',
    name: 'NEMA-17 Stepper Mount',
    category: 'Motion Hardware',
    summary: 'Gusseted L-bracket with 22mm pilot bore and slotted base',
    parameters: [
      { key: 'plateThickness', label: 'Wall Thickness', unit: 'mm', min: 3, max: 8, step: 0.5, defaultValue: 5 },
      { key: 'baseLength', label: 'Base Length', unit: 'mm', min: 44, max: 76, step: 2, defaultValue: 56 },
      { key: 'faceWidth', label: 'Bracket Width', unit: 'mm', min: 44, max: 64, step: 2, defaultValue: 48 },
      { key: 'gussetHeight', label: 'Gusset Height', unit: 'mm', min: 18, max: 42, step: 2, defaultValue: 30 },
      { key: 'slotLength', label: 'Mount Slot', unit: 'mm', min: 6, max: 18, step: 1, defaultValue: 12 },
    ],
  },
  {
    id: 'pillow_block',
    name: 'Bearing Pillow Block',
    category: 'Structural Support',
    summary: 'Machined bearing housing with mounting ears and ball raceway',
    parameters: [
      { key: 'bearingOD', label: 'Bearing Seat OD', unit: 'mm', min: 28, max: 52, step: 2, defaultValue: 36 },
      { key: 'shaftDiameter', label: 'Shaft Diameter', unit: 'mm', min: 10, max: 24, step: 1, defaultValue: 15 },
      { key: 'housingWidth', label: 'Housing Depth', unit: 'mm', min: 18, max: 40, step: 2, defaultValue: 26 },
      { key: 'centerHeight', label: 'Shaft Center H', unit: 'mm', min: 26, max: 48, step: 2, defaultValue: 34 },
      { key: 'boltSpacing', label: 'Mount Span', unit: 'mm', min: 64, max: 112, step: 4, defaultValue: 86 },
    ],
  },
];

export type ParamMap = Record<string, number>;

export function getDefaultParams(presetId: PresetId): ParamMap {
  const preset = PRESETS.find((p) => p.id === presetId);
  if (!preset) return {};
  const map: ParamMap = {};
  for (const param of preset.parameters) {
    map[param.key] = param.defaultValue;
  }
  return map;
}

export interface SliceSample {
  zMm: number;
  areaMm2: number;
  perimeterMm: number;
}

export interface OverhangBucket {
  range: string;
  percentage: number;
  isCritical: boolean;
}

export interface MeshAnalytics {
  triangleCount: number;
  vertexCount: number;
  volumeCm3: number;
  surfaceAreaCm2: number;
  massGrams: number;
  boundingBoxMm: { x: number; y: number; z: number };
  boundsMinMm: { x: number; y: number; z: number };
  boundsMaxMm: { x: number; y: number; z: number };
  centerOfMassMm: { x: number; y: number; z: number };
  isWatertight: boolean;
  openEdgeCount: number;
  sliceProfile: SliceSample[];
  overhangHistogram: OverhangBucket[];
}

export interface CustomStlData {
  fileName: string;
  positions: Float32Array;
  normals: Float32Array;
  triangleCount: number;
}
