import { useCallback, useMemo, useState, type DragEvent } from 'react';
import { Download } from 'lucide-react';
import CadViewport from './components/CadViewport';
import ParameterPanel from './components/ParameterPanel';
import MeshAnalysisView from './components/MeshAnalysisView';
import CadQueryScriptView from './components/CadQueryScriptView';
import SetupGuideView from './components/SetupGuideView';
import {
  MATERIALS,
  PRESETS,
  getDefaultParams,
  type CustomStlData,
  type MaterialId,
  type ParamMap,
  type PresetId,
  type WorkspaceTab,
} from './cad/types';
import {
  computeMeshAnalytics,
  exportTrianglesToBinarySTL,
  parseSTLBuffer,
} from './cad/stlEngine';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('viewport');
  const [presetId, setPresetId] = useState<PresetId>('flanged_coupling');
  const [params, setParams] = useState<ParamMap>(() =>
    getDefaultParams('flanged_coupling')
  );
  const [materialId, setMaterialId] = useState<MaterialId>('aluminum_6061');
  const [customStl, setCustomStl] = useState<CustomStlData | null>(null);
  const [stlError, setStlError] = useState<string | null>(null);
  const [partNames, setPartNames] = useState<string[]>([]);
  const [cadTriangles, setCadTriangles] = useState<Float32Array>(
    () => new Float32Array(0)
  );
  const [exportSuccessName, setExportSuccessName] = useState<string | null>(null);

  const handleSelectPreset = (nextId: PresetId) => {
    setPresetId(nextId);
    setStlError(null);
    if (nextId !== 'custom_stl') {
      setParams(getDefaultParams(nextId));
    }
  };

  const handleChangeParam = (key: string, value: number) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetParams = () => {
    if (presetId !== 'custom_stl') {
      setParams(getDefaultParams(presetId));
    }
  };

  const handleTrianglesReady = useCallback(
    (triangles: Float32Array, names: string[]) => {
      setCadTriangles(triangles);
      setPartNames(names);
    },
    []
  );

  const handleUploadStl = async (file: File) => {
    try {
      setStlError(null);
      const buffer = await file.arrayBuffer();
      const parsed = parseSTLBuffer(buffer, file.name);
      if (parsed.triangleCount === 0) {
        setStlError('Could not read any valid triangles from that STL file.');
        return;
      }
      setCustomStl({
        fileName: file.name,
        positions: parsed.positions,
        normals: parsed.normals,
        triangleCount: parsed.triangleCount,
      });
      setPresetId('custom_stl');
    } catch {
      setStlError('Failed to parse STL file. Ensure it is valid Binary or ASCII STL.');
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.name.toLowerCase().endsWith('.stl')) {
      void handleUploadStl(file);
    }
  };

  const analytics = useMemo(() => {
    const density = MATERIALS[materialId].densityGPerCm3;
    return computeMeshAnalytics(cadTriangles, density);
  }, [cadTriangles, materialId]);

  const partLabel = useMemo(() => {
    if (presetId === 'custom_stl' && customStl) {
      return customStl.fileName;
    }
    return PRESETS.find((p) => p.id === presetId)?.name ?? 'CAD Assembly';
  }, [presetId, customStl]);

  const handleExportStl = () => {
    if (cadTriangles.length === 0) return;
    const baseName =
      presetId === 'custom_stl' && customStl
        ? customStl.fileName.replace(/\.stl$/i, '') + '_repaired.stl'
        : `${presetId}.stl`;
    const buffer = exportTrianglesToBinarySTL(cadTriangles, `MechCAD ${partLabel}`);
    const blob = new Blob([buffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = baseName;
    link.click();
    URL.revokeObjectURL(url);
    setExportSuccessName(baseName);
    window.setTimeout(() => setExportSuccessName(null), 2200);
  };

  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'viewport', label: 'Viewport' },
    { id: 'analysis', label: 'Mesh Analysis' },
    { id: 'script', label: 'CadQuery Script' },
    { id: 'setup', label: 'Setup Guide' },
  ];

  return (
    <div
      className="h-screen w-screen flex flex-col bg-[#F4F5F7] text-slate-900 overflow-hidden"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      data-active-tab={activeTab}
      data-preset={presetId}
    >
      {/* Top Bar Contract: 3 zones separated by gap-8 on desktop */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="#viewport"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('viewport');
          }}
          className="text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          MechCAD
        </a>

        {/* Zone 2: 4 single-line text nav links */}
        <nav
          aria-label="Primary workspace views"
          className="flex items-center gap-3.5 sm:gap-7 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-4 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleExportStl}
            disabled={cadTriangles.length === 0}
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {exportSuccessName ? `Saved ${exportSuccessName}` : 'Export STL'}
          </button>
        </div>
      </header>

      {/* Main Workbench Area */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        {activeTab === 'viewport' && (
          <>
            <ParameterPanel
              presetId={presetId}
              params={params}
              materialId={materialId}
              customStl={customStl}
              partNames={partNames}
              analytics={analytics}
              stlError={stlError}
              onSelectPreset={handleSelectPreset}
              onChangeParam={handleChangeParam}
              onResetParams={handleResetParams}
              onSelectMaterial={setMaterialId}
              onUploadStl={handleUploadStl}
            />
            <section className="flex-1 min-w-0 min-h-[480px] relative">
              <CadViewport
                presetId={presetId}
                params={params}
                materialId={materialId}
                customStl={customStl}
                analytics={analytics}
                partLabel={partLabel}
                onTrianglesReady={handleTrianglesReady}
                onMaterialChange={setMaterialId}
              />
            </section>
          </>
        )}

        {activeTab === 'analysis' && (
          <MeshAnalysisView
            analytics={analytics}
            materialId={materialId}
            partLabel={partLabel}
          />
        )}

        {activeTab === 'script' && (
          <CadQueryScriptView
            presetId={presetId}
            params={params}
            materialId={materialId}
          />
        )}

        {activeTab === 'setup' && <SetupGuideView />}
      </main>
    </div>
  );
}
