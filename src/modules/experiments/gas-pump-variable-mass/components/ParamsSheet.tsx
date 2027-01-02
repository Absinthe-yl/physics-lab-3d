import React from 'react';
import { X } from 'lucide-react';
import { computeDecayRatio, computeInflateStepKpa } from '../physics';
import {
  GasPumpConfig,
  P0_MAX,
  P0_MIN,
  PUMP_DV_MAX,
  PUMP_DV_MIN,
  PumpMode,
  VESSEL_V_MAX,
  VESSEL_V_MIN,
} from '../types';

interface ParamsSheetProps {
  config: GasPumpConfig;
  onChange: (patch: Partial<GasPumpConfig>) => void;
  onSelectMode: (mode: PumpMode) => void;
  onClose: () => void;
}

const PRESETS: {
  label: string;
  desc: string;
  vesselVolumeL: number;
  pumpVolumeL: number;
  p0Kpa: number;
}[] = [
  {
    label: '标准实验',
    desc: 'V 2.0 L  ΔV 0.5 L',
    vesselVolumeL: 2.0,
    pumpVolumeL: 0.5,
    p0Kpa: 100,
  },
  {
    label: '大容器小气筒',
    desc: 'V 4.0 L  ΔV 0.4 L',
    vesselVolumeL: 4.0,
    pumpVolumeL: 0.4,
    p0Kpa: 100,
  },
  {
    label: '等容半衰对比',
    desc: 'V 1.2 L  ΔV 1.2 L',
    vesselVolumeL: 1.2,
    pumpVolumeL: 1.2,
    p0Kpa: 100,
  },
];

export const ParamsSheet: React.FC<ParamsSheetProps> = ({
  config,
  onChange,
  onSelectMode,
  onClose,
}) => {
  const stepKpa = computeInflateStepKpa(
    config.vesselVolumeL,
    config.pumpVolumeL,
    config.p0Kpa
  );
  const decayQ = computeDecayRatio(config.vesselVolumeL, config.pumpVolumeL);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[348px] sm:w-[336px] max-h-[calc(100dvh-116px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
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

      {/* Mode Switcher */}
      <div className="mb-4 grid grid-cols-2 rounded-full bg-slate-900/[0.06] p-0.5 text-[12px] font-medium">
        {(
          [
            { id: 'inflate', label: '打气模式' },
            { id: 'evacuate', label: '抽气模式' },
          ] as const
        ).map((item) => {
          const active = config.mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectMode(item.id)}
              className={`rounded-full py-1.5 transition cursor-pointer ${
                active
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-3.5">
        {/* Vessel Volume V */}
        <div className="rounded-[18px] bg-white/62 p-3.5 ring-1 ring-white/85">
          <div className="mb-2 flex items-center justify-between text-[12px]">
            <span className="font-semibold text-slate-700">容器容积 V</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {config.vesselVolumeL.toFixed(1)} L
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={VESSEL_V_MIN}
            max={VESSEL_V_MAX}
            step={0.2}
            value={config.vesselVolumeL}
            onChange={(e) =>
              onChange({ vesselVolumeL: parseFloat(e.target.value) })
            }
            aria-label="容器容积 V"
          />
          <div className="mt-1.5 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
            <span>1.0 L</span>
            <span>3.0 L</span>
            <span>5.0 L</span>
          </div>
        </div>

        {/* Pump Cylinder Volume ΔV */}
        <div className="rounded-[18px] bg-white/62 p-3.5 ring-1 ring-white/85">
          <div className="mb-2 flex items-center justify-between text-[12px]">
            <span className="font-semibold text-slate-700">气筒容积 ΔV</span>
            <span className="font-semibold text-emerald-700 tabular-nums">
              {config.pumpVolumeL.toFixed(1)} L
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={PUMP_DV_MIN}
            max={PUMP_DV_MAX}
            step={0.1}
            value={config.pumpVolumeL}
            onChange={(e) =>
              onChange({ pumpVolumeL: parseFloat(e.target.value) })
            }
            aria-label="气筒容积 ΔV"
          />
          <div className="mt-1.5 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
            <span>0.2 L</span>
            <span>0.8 L</span>
            <span>1.5 L</span>
          </div>
        </div>

        {/* Initial Pressure p₀ */}
        <div className="rounded-[18px] bg-white/62 p-3.5 ring-1 ring-white/85">
          <div className="mb-2 flex items-center justify-between text-[12px]">
            <span className="font-semibold text-slate-700">初始气压 p₀</span>
            <span className="font-semibold text-sky-700 tabular-nums">
              {config.p0Kpa} kPa
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={P0_MIN}
            max={P0_MAX}
            step={5}
            value={config.p0Kpa}
            onChange={(e) =>
              onChange({ p0Kpa: parseInt(e.target.value, 10) })
            }
            aria-label="初始气压 p₀"
          />
          <div className="mt-1.5 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
            <span>80 kPa</span>
            <span>100 kPa</span>
            <span>120 kPa</span>
          </div>
        </div>

        {/* Live Key Ratio Preview */}
        <div className="grid grid-cols-2 gap-2 rounded-[18px] bg-slate-900/[0.04] p-3 text-[11.5px]">
          <div>
            <div className="text-[10.5px] text-slate-500">打气单次增量 Δp</div>
            <div className="mt-0.5 font-semibold text-emerald-700 tabular-nums">
              +{stepKpa.toFixed(1)} kPa
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-500">抽气衰减公比 q</div>
            <div className="mt-0.5 font-semibold text-sky-700 tabular-nums">
              {decayQ.toFixed(3)}
            </div>
          </div>
        </div>

        {/* Classic Exam Contrast Presets */}
        <div>
          <div className="mb-2 text-[11.5px] font-semibold text-slate-600">
            考点对比预设
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {PRESETS.map((preset) => {
              const active =
                Math.abs(config.vesselVolumeL - preset.vesselVolumeL) < 0.05 &&
                Math.abs(config.pumpVolumeL - preset.pumpVolumeL) < 0.05 &&
                config.p0Kpa === preset.p0Kpa;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChange({
                      vesselVolumeL: preset.vesselVolumeL,
                      pumpVolumeL: preset.pumpVolumeL,
                      p0Kpa: preset.p0Kpa,
                    })
                  }
                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-left transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white/68 text-slate-700 ring-1 ring-white/85 hover:bg-white'
                  }`}
                >
                  <span className="text-[12px] font-semibold">{preset.label}</span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {preset.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Molecule Visibility Toggle */}
        <label className="flex items-center justify-between rounded-[18px] bg-white/62 px-3.5 py-2.5 text-[12px] ring-1 ring-white/85 cursor-pointer">
          <span className="font-semibold text-slate-700">显示气体分子热运动</span>
          <input
            type="checkbox"
            checked={config.showMolecules}
            onChange={(e) => onChange({ showMolecules: e.target.checked })}
            className="h-4 w-4 accent-slate-900 cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
};
