import React from 'react';
import { X } from 'lucide-react';
import {
  CIRCLE_MAX_ALPHA,
  CIRCLE_MIN_ALPHA,
  DynamicEqConfig,
} from '../types';

interface ParamsPopoverProps {
  config: DynamicEqConfig;
  onChange: (patch: Partial<DynamicEqConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const isTriangle = config.mode === 'triangle';
  const minH = Math.round((config.radiusM + 0.4) * 10) / 10;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[316px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">装置参数</span>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full bg-slate-900/[0.06] p-0.5 text-[11px] font-medium">
            {([10, 9.8] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onChange({ gravity: g })}
                className={`rounded-full px-2.5 py-0.5 tabular-nums transition cursor-pointer ${
                  config.gravity === g
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                g={g}
              </button>
            ))}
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
      </div>

      <div className="space-y-3.5 tabular-nums">
        {isTriangle ? (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">半球半径 R</span>
                <span className="font-semibold text-emerald-700">
                  {config.radiusM.toFixed(2)} m
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={0.8}
                max={1.5}
                step={0.05}
                value={config.radiusM}
                onChange={(e) => onChange({ radiusM: parseFloat(e.target.value) })}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">滑轮高度 OC (H)</span>
                <span className="font-semibold text-slate-900">
                  {config.pulleyHeightM.toFixed(2)} m
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={minH}
                max={2.6}
                step={0.05}
                value={config.pulleyHeightM}
                onChange={(e) => onChange({ pulleyHeightM: parseFloat(e.target.value) })}
              />
            </div>
          </>
        ) : (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-slate-700">两绳夹角 α</span>
              <span className="font-semibold text-amber-700">
                {config.alphaDeg.toFixed(0)}°
              </span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={CIRCLE_MIN_ALPHA}
              max={CIRCLE_MAX_ALPHA}
              step={5}
              value={config.alphaDeg}
              onChange={(e) => onChange({ alphaDeg: parseFloat(e.target.value) })}
            />
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">小球质量 m</span>
            <span className="font-semibold text-rose-700">{config.massKg.toFixed(1)} kg</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.5}
            max={4.0}
            step={0.1}
            value={config.massKg}
            onChange={(e) => onChange({ massKg: parseFloat(e.target.value) })}
          />
        </div>
      </div>
    </div>
  );
};
