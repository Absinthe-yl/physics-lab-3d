import React from 'react';
import { X } from 'lucide-react';
import {
  BinaryStarConfig,
  MAX_MASS,
  MAX_SEPARATION_L,
  MIN_MASS,
  MIN_SEPARATION_L,
} from '../types';

interface ParamsPopoverProps {
  config: BinaryStarConfig;
  onChange: (patch: Partial<BinaryStarConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[320px] sm:w-[300px] rounded-[24px] p-4 sm:p-5 text-slate-900">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-[14.5px] font-semibold tracking-tight">参数调节</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-4">
        {/* Star A mass m1 */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-semibold text-rose-700">星体 A 质量 m₁</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {config.m1.toFixed(2)} M☉
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={MIN_MASS}
            max={MAX_MASS}
            step={0.1}
            value={config.m1}
            onChange={(e) => onChange({ m1: parseFloat(e.target.value) })}
          />
        </div>

        {/* Star B mass m2 */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-semibold text-blue-700">星体 B 质量 m₂</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {config.m2.toFixed(2)} M☉
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={MIN_MASS}
            max={MAX_MASS}
            step={0.1}
            value={config.m2}
            onChange={(e) => onChange({ m2: parseFloat(e.target.value) })}
          />
        </div>

        {/* Separation L */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">双星间距 L</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {config.separationL.toFixed(2)} AU
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={MIN_SEPARATION_L}
            max={MAX_SEPARATION_L}
            step={0.1}
            value={config.separationL}
            onChange={(e) => onChange({ separationL: parseFloat(e.target.value) })}
          />
        </div>

        {/* Playback speed */}
        <div className="flex items-center justify-between pt-1">
          <span className="text-[12px] font-medium text-slate-700">倍速播放</span>
          <div className="flex items-center gap-1 rounded-full bg-slate-900/[0.05] p-0.5 text-[11.5px] font-medium">
            {([0.5, 1, 2] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChange({ timeScale: s })}
                className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
                  config.timeScale === s
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
