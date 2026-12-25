import React from 'react';
import { X } from 'lucide-react';
import { BinaryStarConfig, BinaryStarTelemetry } from '../types';

interface DataSheetProps {
  config: BinaryStarConfig;
  telemetry: BinaryStarTelemetry;
  onDemoPreset: (patch: Partial<BinaryStarConfig>) => void;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  onDemoPreset,
  onClose,
}) => {
  const r1Pct = (telemetry.r1 / Math.max(0.01, config.separationL)) * 100;
  const r2Pct = 100 - r1Pct;

  const equalRadius = Math.abs(telemetry.r1 - telemetry.r2) < 0.02;
  const radiusSign = equalRadius ? '=' : telemetry.r1 > telemetry.r2 ? '>' : '<';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[364px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">双星运动数据</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500 tabular-nums">
            m₁ / m₂ = {telemetry.massRatio.toFixed(2)}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Symmetrical Star A vs Star B Comparison Card */}
      <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        {/* Star A */}
        <div className="flex flex-col items-start pr-4">
          <div className="text-[11px] font-semibold text-rose-700">
            星体 A  m₁ {config.m1.toFixed(2)} M☉
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.r1.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">AU</span>
          </div>
          <div className="mt-2 space-y-0.5 text-[11.5px] font-medium text-slate-600">
            <div>v₁ {telemetry.v1.toFixed(2)} AU/yr</div>
            <div>a₁ {telemetry.a1.toFixed(2)} AU/yr²</div>
          </div>
        </div>

        {/* Center divider with comparison badge */}
        <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
          <div className="h-full w-px bg-slate-900/[0.08]" />
          <span
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold shadow-xs ring-1 ${
              equalRadius
                ? 'bg-emerald-50 text-emerald-600 ring-emerald-200/80'
                : 'bg-white text-slate-600 ring-slate-200/90'
            }`}
          >
            {radiusSign}
          </span>
        </div>

        {/* Star B */}
        <div className="flex flex-col items-end pl-4 text-right">
          <div className="text-[11px] font-semibold text-blue-700">
            星体 B  m₂ {config.m2.toFixed(2)} M☉
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.r2.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">AU</span>
          </div>
          <div className="mt-2 space-y-0.5 text-[11.5px] font-medium text-slate-600">
            <div>v₂ {telemetry.v2.toFixed(2)} AU/yr</div>
            <div>a₂ {telemetry.a2.toFixed(2)} AU/yr²</div>
          </div>
        </div>
      </div>

      {/* Live r1, r2 Proportion Bar across L */}
      <div className="mb-3.5 rounded-[20px] bg-white/58 p-3.5 ring-1 ring-white/80 tabular-nums">
        <div className="mb-2 flex items-center justify-between text-[11.5px]">
          <span className="font-semibold text-rose-700">
            r₁ {telemetry.r1.toFixed(2)} AU ({r1Pct.toFixed(0)}%)
          </span>
          <span className="font-medium text-slate-500">L = {config.separationL.toFixed(2)} AU</span>
          <span className="font-semibold text-blue-700">
            r₂ {telemetry.r2.toFixed(2)} AU ({r2Pct.toFixed(0)}%)
          </span>
        </div>

        <div className="relative flex h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
          <div
            className="h-full bg-gradient-to-r from-rose-500 to-amber-500 transition-[width] duration-150"
            style={{ width: `${r1Pct}%` }}
          />
          <div
            className="h-full bg-gradient-to-r from-sky-500 to-blue-600 transition-[width] duration-150"
            style={{ width: `${r2Pct}%` }}
          />
          {/* Center of Mass O marker */}
          <div
            className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-900 shadow-xs ring-2 ring-white transition-[left] duration-150"
            style={{ left: `${r1Pct}%` }}
          />
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
          <span>r₁ / r₂ = m₂ / m₁ = {(telemetry.r1 / telemetry.r2).toFixed(2)}</span>
          <span>v₁ / v₂ = a₁ / a₂ = {(telemetry.v1 / telemetry.v2).toFixed(2)}</span>
        </div>
      </div>

      {/* Shared Invariants (Equal ω, T, F) */}
      <div className="mb-3.5 grid grid-cols-3 gap-2 tabular-nums">
        <div className="rounded-[16px] bg-white/58 px-2.5 py-2 text-center ring-1 ring-white/80">
          <div className="text-[10.5px] font-medium text-slate-500">同角速度 ω</div>
          <div className="mt-0.5 text-[15px] font-semibold text-slate-900">
            {telemetry.omega.toFixed(2)}
          </div>
          <div className="text-[10px] text-slate-400">rad/yr</div>
        </div>
        <div className="rounded-[16px] bg-white/58 px-2.5 py-2 text-center ring-1 ring-white/80">
          <div className="text-[10.5px] font-medium text-slate-500">同周期 T</div>
          <div className="mt-0.5 text-[15px] font-semibold text-slate-900">
            {telemetry.period.toFixed(2)}
          </div>
          <div className="text-[10px] text-slate-400">yr</div>
        </div>
        <div className="rounded-[16px] bg-white/58 px-2.5 py-2 text-center ring-1 ring-white/80">
          <div className="text-[10.5px] font-medium text-emerald-700">万有引力 F</div>
          <div className="mt-0.5 text-[15px] font-semibold text-slate-900">
            {telemetry.forceF.toFixed(2)}
          </div>
          <div className="text-[10px] text-slate-400">M☉ AU/yr²</div>
        </div>
      </div>

      {/* Exact Formula Verification Card */}
      <div className="mb-3.5 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-900">质心平衡 m₁r₁ = m₂r₂</span>
          <span className="font-medium text-slate-700">
            {telemetry.m1r1.toFixed(2)} = {telemetry.m2r2.toFixed(2)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-900">总质量 m₁ + m₂ = ω²L³ / G</span>
          <span className="font-semibold text-emerald-700">
            {telemetry.totalMass.toFixed(2)} = {telemetry.totalMassFromLaw.toFixed(2)} M☉
          </span>
        </div>
      </div>

      {/* Quick Verification Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onDemoPreset({ m1: 1.5, m2: 1.5, separationL: 4.0 })}
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          等质量 1:1
        </button>
        <button
          type="button"
          onClick={() => onDemoPreset({ m1: 2.0, m2: 1.0, separationL: 4.0 })}
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          典型 2:1
        </button>
        <button
          type="button"
          onClick={() => onDemoPreset({ m1: 3.2, m2: 0.8, separationL: 4.5 })}
          className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          主伴星 4:1
        </button>
      </div>
    </div>
  );
};
