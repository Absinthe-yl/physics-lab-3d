import React from 'react';
import { X } from 'lucide-react';
import { LenzLawConfig } from '../types';

interface ParamsSheetProps {
  config: LenzLawConfig;
  onPatchConfig: (patch: Partial<LenzLawConfig>) => void;
  onApplyPreset: (patch: Partial<LenzLawConfig>) => void;
  onClose: () => void;
}

const PRESETS: { label: string; patch: Partial<LenzLawConfig> }[] = [
  {
    label: '标准 N 极插拔',
    patch: { polarity: 1, turns: 300, autoSpeed: 1.8, resistanceOhm: 10 },
  },
  {
    label: 'S 极反向对照',
    patch: { polarity: -1, turns: 300, autoSpeed: 1.8, resistanceOhm: 10 },
  },
  {
    label: '多匝高速强电流',
    patch: { polarity: 1, turns: 500, autoSpeed: 3.0, resistanceOhm: 8 },
  },
  {
    label: '少匝慢速弱电流',
    patch: { polarity: 1, turns: 150, autoSpeed: 0.9, resistanceOhm: 15 },
  },
];

export const ParamsSheet: React.FC<ParamsSheetProps> = ({
  config,
  onPatchConfig,
  onApplyPreset,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[348px] sm:w-[336px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[14.5px] font-semibold tracking-tight text-slate-900">
          实验参数调节
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Quick Contrast Presets */}
      <div className="mb-4">
        <div className="mb-1.5 text-[11px] font-medium text-slate-500">考点对比预设</div>
        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onApplyPreset(p.patch)}
              className="rounded-xl bg-white/75 px-2.5 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.07] transition hover:bg-white hover:text-slate-950 active:scale-[0.98] cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Core Physics Variables */}
      <div className="space-y-3.5 rounded-2xl bg-white/65 p-3.5 ring-1 ring-white/85">
        {/* Coil Turns N */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">线圈匝数 N</span>
            <span className="font-semibold text-slate-900 tabular-nums">{config.turns} 匝</span>
          </div>
          <input
            type="range"
            min={100}
            max={500}
            step={50}
            value={config.turns}
            onChange={(e) => onPatchConfig({ turns: Number(e.target.value) })}
            className="w-full accent-slate-900 cursor-pointer"
          />
          <div className="mt-0.5 flex justify-between text-[10px] text-slate-400 tabular-nums">
            <span>100 匝</span>
            <span>300 匝</span>
            <span>500 匝</span>
          </div>
        </div>

        {/* Auto Insertion Speed */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">插拔速度 v</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {config.autoSpeed.toFixed(1)}x
            </span>
          </div>
          <input
            type="range"
            min={0.6}
            max={3.6}
            step={0.2}
            value={config.autoSpeed}
            onChange={(e) => onPatchConfig({ autoSpeed: Number(e.target.value) })}
            className="w-full accent-slate-900 cursor-pointer"
          />
          <div className="mt-0.5 flex justify-between text-[10px] text-slate-400 tabular-nums">
            <span>慢速 0.6x</span>
            <span>标准 1.8x</span>
            <span>快速 3.6x</span>
          </div>
        </div>

        {/* Total Circuit Resistance R */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">回路总电阻 R</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {config.resistanceOhm} Ω
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={25}
            step={1}
            value={config.resistanceOhm}
            onChange={(e) => onPatchConfig({ resistanceOhm: Number(e.target.value) })}
            className="w-full accent-slate-900 cursor-pointer"
          />
          <div className="mt-0.5 flex justify-between text-[10px] text-slate-400 tabular-nums">
            <span>5 Ω</span>
            <span>10 Ω</span>
            <span>25 Ω</span>
          </div>
        </div>

        {/* Show 3D Field & Force Vectors */}
        <div className="flex items-center justify-between border-t border-slate-900/[0.06] pt-2.5">
          <span className="text-[12px] font-medium text-slate-700">显示 B原 B感 磁力矢量</span>
          <button
            type="button"
            onClick={() => onPatchConfig({ showFieldArrows: !config.showFieldArrows })}
            className={`relative h-6 w-11 rounded-full transition-colors cursor-pointer ${
              config.showFieldArrows ? 'bg-slate-900' : 'bg-slate-300'
            }`}
            aria-label="切换矢量显示"
          >
            <span
              className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                config.showFieldArrows ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
};
