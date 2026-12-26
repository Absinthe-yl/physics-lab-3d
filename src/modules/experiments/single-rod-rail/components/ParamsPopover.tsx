import React from 'react';
import { X } from 'lucide-react';
import { SingleRodConfig } from '../types';

interface ParamsPopoverProps {
  config: SingleRodConfig;
  onChange: (patch: Partial<SingleRodConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[300px] sm:w-[276px] max-h-[calc(100dvh-146px)] overflow-y-auto rounded-[26px] p-4 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[14px] font-semibold">实验参数</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3">
        {/* Mode-specific primary controls */}
        {config.mode === 'resistor' && (
          <>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-rose-700">初速度 v₀</span>
                <span className="font-semibold tabular-nums">{config.v0.toFixed(1)} m/s</span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={1.0}
                max={8.0}
                step={0.5}
                value={config.v0}
                onChange={(e) => onChange({ v0: parseFloat(e.target.value) })}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-amber-700">回路电阻 R</span>
                <span className="font-semibold tabular-nums">{config.resistance.toFixed(1)} Ω</span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={0.5}
                max={5.0}
                step={0.5}
                value={config.resistance}
                onChange={(e) => onChange({ resistance: parseFloat(e.target.value) })}
              />
            </div>
          </>
        )}

        {config.mode === 'capacitor-force' && (
          <>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-emerald-700">恒定拉力 F</span>
                <span className="font-semibold tabular-nums">{config.pullForce.toFixed(1)} N</span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={1.0}
                max={8.0}
                step={0.5}
                value={config.pullForce}
                onChange={(e) => onChange({ pullForce: parseFloat(e.target.value) })}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-sky-700">电容 C</span>
                <span className="font-semibold tabular-nums">{config.capacitance.toFixed(2)} F</span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={0.2}
                max={1.5}
                step={0.1}
                value={config.capacitance}
                onChange={(e) => onChange({ capacitance: parseFloat(e.target.value) })}
              />
            </div>
          </>
        )}

        {config.mode === 'capacitor-discharge' && (
          <>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-rose-700">初始电压 E</span>
                <span className="font-semibold tabular-nums">{config.sourceVoltage.toFixed(1)} V</span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={2.0}
                max={12.0}
                step={0.5}
                value={config.sourceVoltage}
                onChange={(e) => onChange({ sourceVoltage: parseFloat(e.target.value) })}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-sky-700">电容 C</span>
                <span className="font-semibold tabular-nums">{config.capacitance.toFixed(2)} F</span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={0.2}
                max={1.5}
                step={0.1}
                value={config.capacitance}
                onChange={(e) => onChange({ capacitance: parseFloat(e.target.value) })}
              />
            </div>
          </>
        )}

        <div className="h-px bg-slate-900/[0.07]" />

        {/* Common electromagnetic rail parameters */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-slate-600">磁感应强度 B</span>
            <span className="font-semibold tabular-nums">{config.magneticB.toFixed(1)} T</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.5}
            max={2.0}
            step={0.1}
            value={config.magneticB}
            onChange={(e) => onChange({ magneticB: parseFloat(e.target.value) })}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">轨宽 L</span>
              <span className="font-semibold tabular-nums">{config.railWidth.toFixed(1)} m</span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={0.6}
              max={1.2}
              step={0.1}
              value={config.railWidth}
              onChange={(e) => onChange({ railWidth: parseFloat(e.target.value) })}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">棒重 m</span>
              <span className="font-semibold tabular-nums">{config.rodMass.toFixed(1)} kg</span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={0.2}
              max={2.0}
              step={0.1}
              value={config.rodMass}
              onChange={(e) => onChange({ rodMass: parseFloat(e.target.value) })}
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-2.5 text-[12px]">
          <span className="text-slate-600">显示 3D 磁感线</span>
          <button
            type="button"
            onClick={() => onChange({ showField: !config.showField })}
            className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
              config.showField
                ? 'bg-slate-900 text-white'
                : 'bg-slate-900/[0.07] text-slate-600 hover:text-slate-900'
            }`}
          >
            {config.showField ? '已开启' : '已关闭'}
          </button>
        </div>
      </div>
    </div>
  );
};
