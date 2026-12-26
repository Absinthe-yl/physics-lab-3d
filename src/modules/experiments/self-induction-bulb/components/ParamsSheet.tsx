import React from 'react';
import { X } from 'lucide-react';
import { SelfInductionConfig } from '../types';

interface ParamsSheetProps {
  config: SelfInductionConfig;
  onChange: (patch: Partial<SelfInductionConfig>) => void;
  onClose: () => void;
}

export const ParamsSheet: React.FC<ParamsSheetProps> = ({
  config,
  onChange,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet pointer-events-auto flex w-full max-w-[340px] sm:w-[324px] flex-col rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[15px] font-semibold tracking-tight text-slate-900">
          电路参数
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

      <div className="space-y-3.5">
        {/* Bulb Resistance R_灯 */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">
              灯泡电阻 R<sub>灯</sub>
            </span>
            <span className="font-semibold text-amber-700 tabular-nums">
              {config.bulbResistanceOhm.toFixed(0)} Ω
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={4}
            max={24}
            step={1}
            value={config.bulbResistanceOhm}
            onChange={(e) => onChange({ bulbResistanceOhm: parseFloat(e.target.value) })}
          />
        </div>

        {/* Inductor DC Resistance R_L */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">
              线圈电阻 R<sub>L</sub>
            </span>
            <span className="font-semibold text-blue-700 tabular-nums">
              {config.coilResistanceOhm.toFixed(0)} Ω
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={2}
            max={20}
            step={1}
            value={config.coilResistanceOhm}
            onChange={(e) => onChange({ coilResistanceOhm: parseFloat(e.target.value) })}
          />
        </div>

        {/* Inductance L */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">自感系数 L</span>
            <span className="font-semibold text-slate-800 tabular-nums">
              {config.inductanceH.toFixed(1)} H
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.5}
            max={5.0}
            step={0.1}
            value={config.inductanceH}
            onChange={(e) => onChange({ inductanceH: parseFloat(e.target.value) })}
          />
        </div>

        {/* Battery EMF E */}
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
            max={12.0}
            step={0.5}
            value={config.emfV}
            onChange={(e) => onChange({ emfV: parseFloat(e.target.value) })}
          />
        </div>

        <div className="flex items-center justify-between border-t border-slate-900/[0.08] pt-3 text-[12px]">
          <span className="font-medium text-slate-700">电流方向粒子</span>
          <button
            type="button"
            onClick={() => onChange({ showCurrentDots: !config.showCurrentDots })}
            className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
              config.showCurrentDots
                ? 'bg-slate-900 text-white'
                : 'bg-slate-900/[0.06] text-slate-600'
            }`}
          >
            {config.showCurrentDots ? '显示中' : '已隐藏'}
          </button>
        </div>
      </div>
    </div>
  );
};
