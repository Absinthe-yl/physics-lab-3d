import React from 'react';
import { X } from 'lucide-react';
import { ParallelGlassTelemetry } from '../types';

interface DataSheetProps {
  telemetry: ParallelGlassTelemetry;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({ telemetry, onClose }) => {
  const {
    mode,
    refractiveIndex,
    thicknessCm,
    incidentAngleDeg,
    refractedAngleDeg,
    exitAngleDeg,
    criticalAngleDeg,
    sinI,
    sinR,
    interfaceShiftCm,
    lateralShiftCm,
    materialName,
    boundaryShiftError,
    measuredRefractedDeg,
    measuredN,
  } = telemetry;

  const showError =
    mode === 'pins' && boundaryShiftError && incidentAngleDeg >= 0.5;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-[min(336px,calc(100vw-24px))] rounded-[24px] p-4 text-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[13.5px] font-semibold text-slate-900">
          实时光学数据
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭数据面板"
          className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/6 hover:text-slate-900 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary visual focal numbers */}
      <div className="grid grid-cols-2 gap-2.5 pb-3 border-b border-slate-900/8">
        <div>
          <div className="text-[11px] text-slate-500">
            侧移量 Δx
          </div>
          <div className="text-[24px] font-bold tracking-tight text-emerald-700 tabular-nums leading-snug">
            {lateralShiftCm.toFixed(2)}
            <span className="ml-1 text-[12px] font-medium text-slate-500">
              cm
            </span>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-slate-500">
            {materialName} 折射率 n
          </div>
          <div className="text-[24px] font-bold tracking-tight text-sky-700 tabular-nums leading-snug">
            {refractiveIndex.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Secondary angle and sine metrics */}
      <div className="mt-3 space-y-2 text-[12px]">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">入射角 i / 出射角 i&apos;</span>
          <span className="font-semibold text-rose-600 tabular-nums">
            {incidentAngleDeg.toFixed(1)}° / {exitAngleDeg.toFixed(1)}° 平行
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">折射角 r (恒小于临界角 C)</span>
          <span className="font-semibold text-sky-700 tabular-nums">
            {refractedAngleDeg.toFixed(1)}° &lt; {criticalAngleDeg.toFixed(1)}°
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">sin i / sin r</span>
          <span className="font-semibold text-slate-800 tabular-nums">
            {sinI.toFixed(3)} / {sinR.toFixed(3)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">厚度 d / 界面偏移 d tan r</span>
          <span className="font-semibold text-slate-800 tabular-nums">
            {thicknessCm.toFixed(1)} cm / {interfaceShiftCm.toFixed(2)} cm
          </span>
        </div>
      </div>

      {/* Core formulas */}
      <div className="mt-3 border-t border-slate-900/8 pt-2.5 text-[11.5px] text-slate-600 space-y-1">
        <div className="flex items-center justify-between">
          <span>折射定律</span>
          <span className="font-medium text-slate-800">n = sin i / sin r</span>
        </div>
        <div className="flex items-center justify-between">
          <span>平行侧移公式</span>
          <span className="font-medium text-slate-800">
            Δx = d sin(i - r) / cos r
          </span>
        </div>
      </div>

      {/* Boundary shift error comparison */}
      {showError && (
        <div className="mt-3 rounded-2xl bg-orange-50/90 px-3 py-2 text-[11.5px] text-orange-900 border border-orange-200/80">
          <div className="font-semibold text-orange-700">
            下边界 bb&apos; 外移误差对比
          </div>
          <div className="mt-1 flex items-center justify-between tabular-nums">
            <span>
              r测 = {measuredRefractedDeg.toFixed(1)}° &gt; r真 ={' '}
              {refractedAngleDeg.toFixed(1)}°
            </span>
            <span className="font-bold text-orange-700">
              n测 = {measuredN.toFixed(2)} 偏小
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
