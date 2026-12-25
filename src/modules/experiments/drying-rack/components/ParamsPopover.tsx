import React from 'react';
import { X } from 'lucide-react';
import {
  DryingRackConfig,
  RACK_MAX_HEIGHT_M,
  RACK_MIN_HEIGHT_M,
} from '../types';

interface ParamsPopoverProps {
  config: DryingRackConfig;
  onChange: (patch: Partial<DryingRackConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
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
        {/* Rope total length L */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">绳子总长 L</span>
            <span className="font-semibold text-slate-900">{config.ropeLengthM.toFixed(2)} m</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={2.2}
            max={3.0}
            step={0.05}
            value={config.ropeLengthM}
            onChange={(e) => onChange({ ropeLengthM: parseFloat(e.target.value) })}
          />
        </div>

        {/* Garment mass m */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">衣物质量 m</span>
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

        {/* Left ring height hA */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">左环高度 h<sub>A</sub></span>
            <span className="font-semibold text-slate-900">{config.leftHeightM.toFixed(2)} m</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={RACK_MIN_HEIGHT_M}
            max={RACK_MAX_HEIGHT_M}
            step={0.05}
            value={config.leftHeightM}
            onChange={(e) => onChange({ leftHeightM: parseFloat(e.target.value) })}
          />
        </div>

        {/* Fixed-knot segment ratio (only in fixed mode) */}
        {config.knotMode === 'fixed' && (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-slate-700">死结左段占比 L₁ / L</span>
              <span className="font-semibold text-blue-700">
                {Math.round(config.fixedRatio * 100)}%
              </span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={0.3}
              max={0.7}
              step={0.05}
              value={config.fixedRatio}
              onChange={(e) => onChange({ fixedRatio: parseFloat(e.target.value) })}
            />
          </div>
        )}
      </div>
    </div>
  );
};
