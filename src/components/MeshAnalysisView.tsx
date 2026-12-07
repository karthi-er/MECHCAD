import { useState } from 'react';
import {
  MATERIALS,
  type MaterialId,
  type MeshAnalytics,
} from '../cad/types';

interface MeshAnalysisViewProps {
  analytics: MeshAnalytics;
  materialId: MaterialId;
  partLabel: string;
}

export default function MeshAnalysisView({
  analytics,
  materialId,
  partLabel,
}: MeshAnalysisViewProps) {
  const [hoveredSliceIdx, setHoveredSliceIdx] = useState<number | null>(null);
  const material = MATERIALS[materialId];

  const maxArea = Math.max(
    1,
    ...analytics.sliceProfile.map((s) => s.areaMm2)
  );
  const chartW = 560;
  const chartH = 220;
  const padL = 52;
  const padR = 18;
  const padT = 16;
  const padB = 34;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const points = analytics.sliceProfile.map((s, idx) => {
    const x =
      padL +
      (analytics.sliceProfile.length <= 1
        ? innerW / 2
        : (idx / (analytics.sliceProfile.length - 1)) * innerW);
    const y = padT + innerH - (s.areaMm2 / maxArea) * innerH;
    return { x, y, sample: s };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  const hovered = hoveredSliceIdx !== null ? points[hoveredSliceIdx] : null;

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Mesh &amp; Mass Property Analysis
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              {partLabel} · {material.name} ({material.densityGPerCm3.toFixed(2)} g/cm³)
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600">
            {analytics.vertexCount.toLocaleString()} vertices ·{' '}
            {analytics.triangleCount.toLocaleString()} facets
          </div>
        </div>

        {/* 4-Column Engineering KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Solid Volume</div>
            <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {analytics.volumeCm3.toFixed(2)}{' '}
              <span className="text-sm font-normal text-slate-500">cm³</span>
            </div>
            <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              {(analytics.volumeCm3 * 1000).toFixed(0)} mm³
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Estimated Mass</div>
            <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {analytics.massGrams.toFixed(2)}{' '}
              <span className="text-sm font-normal text-slate-500">g</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {material.alloy}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Surface Area</div>
            <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {analytics.surfaceAreaCm2.toFixed(2)}{' '}
              <span className="text-sm font-normal text-slate-500">cm²</span>
            </div>
            <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              {analytics.boundingBoxMm.x} × {analytics.boundingBoxMm.y} × {analytics.boundingBoxMm.z} mm
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">Manifold Integrity</div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900">
              {analytics.isWatertight ? 'Watertight' : 'Open Mesh'}
            </div>
            <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              {analytics.openEdgeCount} non-manifold edges
            </div>
          </div>
        </div>

        {/* Interactive Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Chart 1: Z-Height Cross-Sectional Area Profile */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Z-Height Cross-Sectional Area Profile
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Horizontal slice area along build axis Z (hover points to inspect)
                </p>
              </div>
              {hovered && (
                <div className="text-right text-xs font-mono tabular-nums text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200">
                  Z={hovered.sample.zMm} mm · {hovered.sample.areaMm2.toFixed(0)} mm²
                </div>
              )}
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full h-auto min-w-[380px]"
                role="img"
                aria-label="Z-Height Cross-Sectional Area Chart"
              >
                {/* Y-axis horizontal gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = padT + innerH * (1 - frac);
                  const val = Math.round(maxArea * frac);
                  return (
                    <g key={frac}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeWidth={1}
                      />
                      <text
                        x={padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-500 text-[10px] font-mono"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {/* Area fill & line */}
                {areaPath && (
                  <path d={areaPath} fill="rgba(29, 78, 216, 0.12)" />
                )}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#1d4ed8"
                    strokeWidth={2}
                  />
                )}

                {/* Interactive data points */}
                {points.map((pt, idx) => {
                  const active = hoveredSliceIdx === idx;
                  return (
                    <g key={idx}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={active ? 5 : 3.2}
                        fill={active ? '#1e40af' : '#1d4ed8'}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={12}
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredSliceIdx(idx)}
                        onMouseLeave={() => setHoveredSliceIdx(null)}
                      />
                      {idx % 3 === 0 && (
                        <text
                          x={pt.x}
                          y={chartH - 12}
                          textAnchor="middle"
                          className="fill-slate-500 text-[10px] font-mono"
                        >
                          {pt.sample.zMm}mm
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Chart 2: Downward Overhang Angle Distribution */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Overhang Angle Distribution (Printability)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Downward-facing surface area by angle from horizontal build plate
              </p>
            </div>

            <div className="space-y-3">
              {analytics.overhangHistogram.map((bucket) => (
                <div key={bucket.range} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-medium text-slate-700">
                      {bucket.range}{' '}
                      <span className="font-sans text-slate-400">
                        {bucket.isCritical ? '· Support check' : '· Self-supporting'}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {bucket.percentage.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        bucket.isCritical ? 'bg-amber-600' : 'bg-blue-700'
                      }`}
                      style={{ width: `${Math.min(100, bucket.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Coordinate Bounds & Center of Mass Table */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            Bounding Envelope &amp; Center of Mass (CAD Z-Up Frame)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-medium">Axis</th>
                  <th className="py-2 pr-4 font-medium">Min (mm)</th>
                  <th className="py-2 pr-4 font-medium">Max (mm)</th>
                  <th className="py-2 pr-4 font-medium">Span (mm)</th>
                  <th className="py-2 font-medium">Center of Mass (mm)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-slate-900">
                {(['x', 'y', 'z'] as const).map((axis) => (
                  <tr key={axis}>
                    <td className="py-2.5 pr-4 font-semibold uppercase">{axis}</td>
                    <td className="py-2.5 pr-4">{analytics.boundsMinMm[axis].toFixed(2)}</td>
                    <td className="py-2.5 pr-4">{analytics.boundsMaxMm[axis].toFixed(2)}</td>
                    <td className="py-2.5 pr-4 font-semibold">{analytics.boundingBoxMm[axis].toFixed(2)}</td>
                    <td className="py-2.5">{analytics.centerOfMassMm[axis].toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
