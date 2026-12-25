import React from 'react';
import { X } from 'lucide-react';
import { CATHODE_METALS, PhotoelectricConfig } from '../types';

interface ParamsPopoverProps {
  config: PhotoelectricConfig;
  onChange: (patch: Partial<PhotoelectricConfig>) => void;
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
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-4 tabular-nums">
        {/* Cathode Metal Selection */}
        <div>
          <div className="mb-2 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">阴极金属 K</span>
            <span className="text-[11px] font-medium text-slate-400">逸出功 W₀</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {CATHODE_METALS.map((m) => {
              const active = config.metalId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ metalId: m.id })}
                  className={`flex items-center justify-between rounded-[14px] px-3 py-2 text-[12px] transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white font-semibold shadow-sm'
                      : 'bg-white/70 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
                  }`}
                >
                  <span>
                    {m.name} {m.symbol}
                  </span>
                  <span
                    className={`text-[11px] ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {m.workFunctionEv.toFixed(2)} eV
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Light Intensity */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">光照强度</span>
            <span className="font-semibold text-slate-900">
              {Math.round(config.intensity * 100)}%
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.2}
            max={1.0}
            step={0.1}
            value={config.intensity}
            onChange={(e) => onChange({ intensity: parseFloat(e.target.value) })}
          />
        </div>

        {/* Quick Toggles */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => onChange({ lampOn: !config.lampOn })}
            className={`rounded-full py-1.5 text-[12px] font-medium transition cursor-pointer ${
              config.lampOn
                ? 'bg-slate-900 text-white'
                : 'bg-white/75 text-slate-600 ring-1 ring-slate-900/[0.08]'
            }`}
          >
            {config.lampOn ? '光源已开启' : '光源已关闭'}
          </button>
          <button
            type="button"
            onClick={() => onChange({ showEField: !config.showEField })}
            className={`rounded-full py-1.5 text-[12px] font-medium transition cursor-pointer ${
              config.showEField
                ? 'bg-slate-900 text-white'
                : 'bg-white/75 text-slate-600 ring-1 ring-slate-900/[0.08]'
            }`}
          >
            {config.showEField ? '受力方向 开' : '受力方向 关'}
          </button>
        </div>
      </div>
    </div>
  );
};
