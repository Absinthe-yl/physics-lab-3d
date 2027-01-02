import React from 'react';
import { X } from 'lucide-react';
import {
  ANGLE_MAX_DEG,
  ANGLE_MIN_DEG,
  D_MAX_CM,
  D_MIN_CM,
  MATERIAL_PRESETS,
  N_MAX,
  N_MIN,
  ParallelGlassConfig,
} from '../types';

interface ParamsSheetProps {
  config: ParallelGlassConfig;
  onChange: (patch: Partial<ParallelGlassConfig>) => void;
  onClose: () => void;
}

export const ParamsSheet: React.FC<ParamsSheetProps> = ({
  config,
  onChange,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet pointer-events-auto w-[min(320px,calc(100vw-24px))] rounded-[24px] p-4 text-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[13.5px] font-semibold text-slate-900">
          实验参数调节
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭参数面板"
          className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/6 hover:text-slate-900 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Material presets */}
      <div className="mb-3.5">
        <div className="mb-1.5 text-[11.5px] font-medium text-slate-500">
          介质预设
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {MATERIAL_PRESETS.map((preset) => {
            const active = Math.abs(config.refractiveIndex - preset.n) < 0.015;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ refractiveIndex: preset.n })}
                className={`rounded-xl px-2 py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white/70 text-slate-700 hover:bg-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sliders */}
      <div className="space-y-3">
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">折射率 n</span>
            <span className="font-semibold text-sky-700 tabular-nums">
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
            onChange={(e) =>
              onChange({ refractiveIndex: parseFloat(e.target.value) })
            }
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">玻璃砖厚度 d</span>
            <span className="font-semibold text-emerald-700 tabular-nums">
              {config.thicknessCm.toFixed(1)} cm
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={D_MIN_CM}
            max={D_MAX_CM}
            step={0.1}
            value={config.thicknessCm}
            onChange={(e) =>
              onChange({ thicknessCm: parseFloat(e.target.value) })
            }
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">入射角 i</span>
            <span className="font-semibold text-rose-600 tabular-nums">
              {config.incidentAngleDeg.toFixed(1)}°
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={ANGLE_MIN_DEG}
            max={ANGLE_MAX_DEG}
            step={0.5}
            value={config.incidentAngleDeg}
            onChange={(e) =>
              onChange({ incidentAngleDeg: parseFloat(e.target.value) })
            }
          />
        </div>
      </div>

      {/* Classic Gaokao boundary shift error toggle */}
      <div className="mt-3.5 border-t border-slate-900/8 pt-3">
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <div>
            <div className="text-[12px] font-semibold text-slate-800">
              玻璃砖边界偏移误差
            </div>
            <div className="text-[11px] text-slate-500">
              模拟下边界 bb&apos; 画宽导致 r测 偏大
            </div>
          </div>
          <input
            type="checkbox"
            checked={config.boundaryShiftError}
            onChange={(e) =>
              onChange({
                mode: e.target.checked ? 'pins' : config.mode,
                boundaryShiftError: e.target.checked,
              })
            }
            className="h-4 w-4 accent-orange-600 cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
};
