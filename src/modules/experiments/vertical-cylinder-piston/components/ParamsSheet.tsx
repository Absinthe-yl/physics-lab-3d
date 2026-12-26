import React from 'react';
import { X } from 'lucide-react';
import {
  CylinderConfig,
  CylinderMode,
  EXTRA_MASS_MAX,
  EXTRA_MASS_MIN,
  SPRING_K_MAX,
  SPRING_K_MIN,
  T_INITIAL,
  TEMP_MAX,
  TEMP_MIN,
} from '../types';

interface ParamsSheetProps {
  config: CylinderConfig;
  onChange: (patch: Partial<CylinderConfig>) => void;
  onSelectMode: (mode: CylinderMode) => void;
  onClose: () => void;
}

const MODE_OPTIONS: { id: CylinderMode; label: string }[] = [
  { id: 'isothermal', label: '等温加砝码' },
  { id: 'isobaric', label: '等压升降温' },
  { id: 'spring', label: '弹簧联动' },
];

export const ParamsSheet: React.FC<ParamsSheetProps> = ({
  config,
  onChange,
  onSelectMode,
  onClose,
}) => {
  const isIsothermal = config.mode === 'isothermal';
  const isSpring = config.mode === 'spring';
  const displayTemp = isIsothermal ? T_INITIAL : config.temperature;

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
      <div className="mb-4 grid grid-cols-3 rounded-full bg-slate-900/[0.06] p-0.5 text-[11.5px] font-medium">
        {MODE_OPTIONS.map((item) => {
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

      <div className="space-y-4">
        {/* Extra Brass Weights Δm */}
        <div className="rounded-[18px] bg-white/62 p-3.5 ring-1 ring-white/85">
          <div className="mb-2 flex items-center justify-between text-[12px]">
            <span className="font-semibold text-slate-700">叠加砝码 Δm</span>
            <span className="font-semibold text-amber-700 tabular-nums">
              {config.extraMass} kg
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={EXTRA_MASS_MIN}
            max={EXTRA_MASS_MAX}
            step={1}
            value={config.extraMass}
            onChange={(e) => onChange({ extraMass: parseInt(e.target.value, 10) })}
            aria-label="叠加砝码质量"
          />
          <div className="mt-1.5 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
            <span>0 kg</span>
            <span>3 kg</span>
            <span>6 kg</span>
          </div>
        </div>

        {/* Temperature T */}
        <div className="rounded-[18px] bg-white/62 p-3.5 ring-1 ring-white/85">
          <div className="mb-2 flex items-center justify-between text-[12px]">
            <span className="font-semibold text-slate-700">气体温度 T</span>
            <span className="font-semibold text-orange-700 tabular-nums">
              {isIsothermal ? '300 K 等温锁定' : `${displayTemp} K (${displayTemp - 273} ℃)`}
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full disabled:opacity-45"
            min={TEMP_MIN}
            max={TEMP_MAX}
            step={5}
            disabled={isIsothermal}
            value={displayTemp}
            onChange={(e) => onChange({ temperature: parseInt(e.target.value, 10) })}
            aria-label="气体温度"
          />
          <div className="mt-1.5 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
            <span>200 K</span>
            <span>300 K</span>
            <span>450 K</span>
            <span>600 K</span>
          </div>
        </div>

        {/* Spring Stiffness k (shown in spring mode) */}
        {isSpring && (
          <div className="rounded-[18px] bg-white/62 p-3.5 ring-1 ring-white/85">
            <div className="mb-2 flex items-center justify-between text-[12px]">
              <span className="font-semibold text-slate-700">弹簧劲度系数 k</span>
              <span className="font-semibold text-indigo-700 tabular-nums">
                {config.springK} N/m
              </span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={SPRING_K_MIN}
              max={SPRING_K_MAX}
              step={50}
              value={config.springK}
              onChange={(e) => onChange({ springK: parseInt(e.target.value, 10) })}
              aria-label="弹簧劲度系数"
            />
            <div className="mt-1.5 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
              <span>100 N/m</span>
              <span>500 N/m</span>
              <span>1000 N/m</span>
            </div>
          </div>
        )}

        {/* Force Vectors Toggle */}
        <div className="flex items-center justify-between rounded-[18px] bg-white/62 px-3.5 py-2.5 ring-1 ring-white/85">
          <span className="text-[12.5px] font-semibold text-slate-700">显示受力矢量</span>
          <button
            type="button"
            onClick={() => onChange({ showForces: !config.showForces })}
            className={`relative h-6 w-11 rounded-full transition-colors cursor-pointer ${
              config.showForces ? 'bg-slate-900' : 'bg-slate-300'
            }`}
            aria-label="切换受力矢量显示"
          >
            <span
              className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                config.showForces ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
};
