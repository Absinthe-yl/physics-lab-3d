import React from 'react';
import { X } from 'lucide-react';
import { BulbIvConfig, BulbIvTelemetry } from '../types';

interface ParamsSheetProps {
  config: BulbIvConfig;
  telemetry: BulbIvTelemetry;
  onChange: (patch: Partial<BulbIvConfig>) => void;
  onClose: () => void;
}

export const ParamsSheet: React.FC<ParamsSheetProps> = ({
  config,
  telemetry,
  onChange,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[340px] sm:w-[324px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[15px] font-semibold tracking-tight text-slate-900">
          实验参数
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

      {/* Quick Exam Condition Presets */}
      <div className="mb-3.5 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onChange({ wiringMode: 'divider', wiperPos: 0 })}
          className="rounded-full bg-white/75 px-2 py-1.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          零压起点
        </button>
        <button
          type="button"
          onClick={() => onChange({ wiringMode: 'divider', wiperPos: 0.895 })}
          className="rounded-full bg-white/75 px-2 py-1.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-500/25 transition hover:bg-white cursor-pointer"
        >
          额定 3.8 V
        </button>
        <button
          type="button"
          onClick={() => onChange({ wiringMode: 'limiter', wiperPos: 0 })}
          className="rounded-full bg-white/75 px-2 py-1.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-500/25 transition hover:bg-white cursor-pointer"
        >
          限流盲区
        </button>
      </div>

      <div className="space-y-3.5">
        {/* Power Supply EMF E */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">电源电动势 E</span>
            <span className="font-semibold text-slate-800 tabular-nums">
              {config.emfV.toFixed(1)} V
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={3.0}
            max={6.0}
            step={0.1}
            value={config.emfV}
            onChange={(e) => onChange({ emfV: parseFloat(e.target.value) })}
          />
        </div>

        {/* Rheostat Rp */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">变阻器最大阻值 Rp</span>
            <span className="font-semibold text-blue-700 tabular-nums">
              {config.rpOhm.toFixed(0)} Ω
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={5}
            max={50}
            step={1}
            value={config.rpOhm}
            onChange={(e) => onChange({ rpOhm: parseFloat(e.target.value) })}
          />
        </div>

        {/* Cold filament resistance R冷 */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">灯丝冷态电阻 R冷</span>
            <span className="font-semibold text-amber-700 tabular-nums">
              {config.rColdOhm.toFixed(1)} Ω
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={1.5}
            max={5.0}
            step={0.1}
            value={config.rColdOhm}
            onChange={(e) => onChange({ rColdOhm: parseFloat(e.target.value) })}
          />
        </div>

        {/* Wiper position */}
        <div className="border-t border-slate-900/[0.08] pt-3">
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">滑片位置 P</span>
            <span className="font-semibold text-blue-700 tabular-nums">
              {Math.round(config.wiperPos * 100)}% ({telemetry.voltageV.toFixed(2)} V)
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0}
            max={1}
            step={0.005}
            value={config.wiperPos}
            onChange={(e) => onChange({ wiperPos: parseFloat(e.target.value) })}
          />
        </div>

        {/* Current beads toggle */}
        <div className="flex items-center justify-between border-t border-slate-900/[0.08] pt-3 text-[12px]">
          <span className="font-medium text-slate-700">电流方向粒子</span>
          <button
            type="button"
            onClick={() => onChange({ showCurrentBeads: !config.showCurrentBeads })}
            className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
              config.showCurrentBeads
                ? 'bg-slate-900 text-white'
                : 'bg-slate-900/[0.06] text-slate-600'
            }`}
          >
            {config.showCurrentBeads ? '显示中' : '已隐藏'}
          </button>
        </div>
      </div>
    </div>
  );
};
