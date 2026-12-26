import React from 'react';
import { X } from 'lucide-react';
import { computeCriticalAngleDeg } from '../physics';
import {
  MATERIAL_PRESETS,
  N_MAX,
  N_MIN,
  SemicircleRefractionConfig,
} from '../types';

interface ParamsSheetProps {
  config: SemicircleRefractionConfig;
  onChange: (patch: Partial<SemicircleRefractionConfig>) => void;
  onClose: () => void;
}

export const ParamsSheet: React.FC<ParamsSheetProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const critDeg = computeCriticalAngleDeg(config.refractiveIndex);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[356px] sm:w-[344px] max-h-[calc(100dvh-116px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">介质与色散参数</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Material Presets */}
      <div className="mb-3.5 rounded-[20px] bg-white/62 p-3.5 ring-1 ring-white/85">
        <div className="mb-2 text-[11.5px] font-semibold text-slate-600">常见透明介质</div>
        <div className="flex flex-wrap gap-1.5">
          {MATERIAL_PRESETS.map((preset) => {
            const active = Math.abs(config.refractiveIndex - preset.n) < 0.008;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ refractiveIndex: preset.n })}
                className={`rounded-full px-3 py-1.5 text-[11.5px] font-medium transition cursor-pointer tabular-nums ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white/80 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Smooth Refractive Index n Slider */}
      <div className="mb-3.5 rounded-[20px] bg-white/62 p-3.5 ring-1 ring-white/85 tabular-nums">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-[12px] font-semibold text-slate-700">折射率 n</span>
          <span className="text-[16px] font-semibold text-slate-900">
            {config.refractiveIndex.toFixed(2)}
          </span>
        </div>
        <input
          type="range"
          className="ios-slider w-full"
          min={N_MIN}
          max={N_MAX}
          step={0.01}
          value={config.refractiveIndex}
          onChange={(e) => onChange({ refractiveIndex: parseFloat(e.target.value) })}
          aria-label="折射率"
        />
        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
          <span>1.25</span>
          <span className="font-medium text-rose-600">临界角 C = {critDeg.toFixed(1)}°</span>
          <span>2.42</span>
        </div>
      </div>

      {/* Red / Violet Dispersion Comparison Toggle */}
      <div className="rounded-[20px] bg-white/62 p-3.5 ring-1 ring-white/85">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[12.5px] font-semibold text-slate-900">红紫复色对比</div>
            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              n紫 &gt; n红 且 C紫 &lt; C红 紫光先全反射
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.dualColor}
            onClick={() => onChange({ dualColor: !config.dualColor })}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 cursor-pointer ${
              config.dualColor ? 'bg-violet-600' : 'bg-slate-900/18'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                config.dualColor ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
};
