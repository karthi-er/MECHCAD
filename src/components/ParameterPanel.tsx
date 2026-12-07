import { useRef, type ChangeEvent } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import {
  MATERIALS,
  PRESETS,
  type CustomStlData,
  type MaterialId,
  type MeshAnalytics,
  type ParamMap,
  type PresetId,
} from '../cad/types';

interface ParameterPanelProps {
  presetId: PresetId;
  params: ParamMap;
  materialId: MaterialId;
  customStl: CustomStlData | null;
  partNames: string[];
  analytics: MeshAnalytics;
  stlError: string | null;
  onSelectPreset: (id: PresetId) => void;
  onChangeParam: (key: string, value: number) => void;
  onResetParams: () => void;
  onSelectMaterial: (id: MaterialId) => void;
  onUploadStl: (file: File) => void;
}

export default function ParameterPanel({
  presetId,
  params,
  materialId,
  customStl,
  partNames,
  analytics,
  stlError,
  onSelectPreset,
  onChangeParam,
  onResetParams,
  onSelectMaterial,
  onUploadStl,
}: ParameterPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activePreset = PRESETS.find((p) => p.id === presetId);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadStl(file);
    }
    e.target.value = '';
  };

  return (
    <aside className="w-full lg:w-[332px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col lg:overflow-y-auto">
      {/* Section 1: Assembly Preset Selector */}
      <div className="p-4 border-b border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Parametric Assembly</h2>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import STL
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".stl"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Import binary or ASCII STL file"
          />
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          {PRESETS.map((preset) => {
            const selected = presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-blue-50/70 border-blue-600 text-slate-900'
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <div className="text-xs font-semibold leading-tight">{preset.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  {preset.category} · {preset.parameters.length} parameters
                </div>
              </button>
            );
          })}

          {customStl && (
            <button
              type="button"
              onClick={() => onSelectPreset('custom_stl')}
              className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                presetId === 'custom_stl'
                  ? 'bg-blue-50/70 border-blue-600 text-slate-900'
                  : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="text-xs font-semibold truncate">{customStl.fileName}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Imported STL · {customStl.triangleCount.toLocaleString()} triangles
              </div>
            </button>
          )}
        </div>

        {stlError && (
          <p role="alert" className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
            {stlError}
          </p>
        )}
      </div>

      {/* Section 2: Parametric Dimensions */}
      <div className="p-4 border-b border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Dimensions &amp; Material</h2>
          {activePreset && (
            <button
              type="button"
              onClick={onResetParams}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>

        {activePreset ? (
          <div className="space-y-3.5">
            {activePreset.parameters.map((def) => {
              const val = params[def.key] ?? def.defaultValue;
              return (
                <div key={def.key}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor={`param-${def.key}`} className="font-medium text-slate-700">
                      {def.label}
                    </label>
                    <span className="font-mono tabular-nums text-slate-900 font-medium">
                      {val} {def.unit}
                    </span>
                  </div>
                  <input
                    id={`param-${def.key}`}
                    type="range"
                    min={def.min}
                    max={def.max}
                    step={def.step}
                    value={val}
                    onChange={(e) => onChangeParam(def.key, Number(e.target.value))}
                    className="cad-slider w-full"
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-600 leading-relaxed">
            Viewing imported external STL mesh. Select a parametric preset above to edit CadQuery feature dimensions.
          </p>
        )}

        <div className="mt-4 pt-3.5 border-t border-slate-100">
          <label htmlFor="material-select" className="block text-xs font-medium text-slate-700 mb-1.5">
            Engineering Alloy / Polymer
          </label>
          <select
            id="material-select"
            value={materialId}
            onChange={(e) => onSelectMaterial(e.target.value as MaterialId)}
            className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          >
            {(Object.keys(MATERIALS) as MaterialId[]).map((id) => {
              const mat = MATERIALS[id];
              return (
                <option key={id} value={id}>
                  {mat.name} ({mat.densityGPerCm3.toFixed(2)} g/cm³)
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Section 3: Mesh Summary & Sub-Part Hierarchy */}
      <div className="p-4 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 mb-2">Mesh Properties</h2>
          <dl className="divide-y divide-slate-100 text-xs">
            <div className="py-1.5 flex items-center justify-between">
              <dt className="text-slate-500">Volume</dt>
              <dd className="font-mono tabular-nums text-slate-900 font-medium">
                {analytics.volumeCm3.toFixed(2)} cm³
              </dd>
            </div>
            <div className="py-1.5 flex items-center justify-between">
              <dt className="text-slate-500">Mass</dt>
              <dd className="font-mono tabular-nums text-slate-900 font-medium">
                {analytics.massGrams.toFixed(2)} g
              </dd>
            </div>
            <div className="py-1.5 flex items-center justify-between">
              <dt className="text-slate-500">Surface Area</dt>
              <dd className="font-mono tabular-nums text-slate-900 font-medium">
                {analytics.surfaceAreaCm2.toFixed(2)} cm²
              </dd>
            </div>
            <div className="py-1.5 flex items-center justify-between">
              <dt className="text-slate-500">Triangles</dt>
              <dd className="font-mono tabular-nums text-slate-900 font-medium">
                {analytics.triangleCount.toLocaleString()}
              </dd>
            </div>
            <div className="py-1.5 flex items-center justify-between">
              <dt className="text-slate-500">Manifold Topology</dt>
              <dd className="font-medium text-slate-900">
                {analytics.isWatertight
                  ? 'Watertight (Closed)'
                  : `${analytics.openEdgeCount} Open Edges`}
              </dd>
            </div>
          </dl>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-slate-700 mb-1.5">
            Assembly Solids ({partNames.length})
          </h3>
          <ul className="space-y-1 text-xs text-slate-600">
            {partNames.slice(0, 8).map((name, idx) => (
              <li key={`${name}-${idx}`} className="flex items-center justify-between py-0.5">
                <span className="truncate">{name}</span>
                <span className="font-mono text-[11px] text-slate-400">#{idx + 1}</span>
              </li>
            ))}
            {partNames.length > 8 && (
              <li className="text-[11px] text-slate-400 pt-0.5">
                +{partNames.length - 8} additional fastener elements
              </li>
            )}
          </ul>
        </div>
      </div>
    </aside>
  );
}
