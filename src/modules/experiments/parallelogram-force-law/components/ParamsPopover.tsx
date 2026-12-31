import React from 'react';
import { X } from 'lucide-react';
import {
  MAX_RESULTANT_N,
  MIN_COMPONENT_N,
  MIN_RESULTANT_N,
  ParallelogramConfig,
} from '../types';

interface ParamsPopoverProps {
  config: ParallelogramConfig;
  onChange: (patch: Partial<ParallelogramConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const isRotate = config.mode === 'rotate90';
  const maxF2 = isRotate ? Math.max(MIN_COMPONENT_N, Math.round((config.resultantN - 0.5) * 100) / 100) : 4.2;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[316px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">实验参数</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3.5 tabular-nums">
        {/* Resultant force F合 */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">等效合力 F合</span>
            <span className="font-semibold text-emerald-700">
              {config.resultantN.toFixed(2)} N
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={MIN_RESULTANT_N}
            max={MAX_RESULTANT_N}
            step={0.1}
            value={config.resultantN}
            onChange={(e) => onChange({ resultantN: parseFloat(e.target.value) })}
          />
        </div>

        {/* Dynamometer b force F2 */}
        {config.mode !== 'single' && (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-slate-700">b 示数 F₂</span>
              <span className="font-semibold text-blue-700">{config.f2MagN.toFixed(2)} N</span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={MIN_COMPONENT_N}
              max={maxF2}
              step={0.05}
              value={Math.min(config.f2MagN, maxF2)}
              onChange={(e) => onChange({ f2MagN: parseFloat(e.target.value) })}
            />
          </div>
        )}

        {/* Rotation angle φ in rotate90 mode */}
        {isRotate && (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-slate-700">旋转角 φ</span>
              <span className="font-semibold text-rose-700">{config.phiDeg.toFixed(1)}°</span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={0}
              max={90}
              step={1}
              value={config.phiDeg}
              onChange={(e) =>
                onChange({ phiDeg: parseFloat(e.target.value), isPlaying: false })
              }
            />
          </div>
        )}

        {/* Show force vectors & parallelogram toggle */}
        <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-3">
          <span className="text-[12.5px] font-medium text-slate-700">显示图示</span>
          <button
            type="button"
            role="switch"
            aria-checked={config.showVectors}
            onClick={() => onChange({ showVectors: !config.showVectors })}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
              config.showVectors ? 'bg-slate-900' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                config.showVectors ? 'translate-x-5.5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
};
