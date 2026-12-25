import React from 'react';
import { X } from 'lucide-react';
import { DoubleRodConfig, DoubleRodMode } from '../types';

interface ParamsPopoverProps {
  config: DoubleRodConfig;
  onChange: (patch: Partial<DoubleRodConfig>) => void;
  onModeChange: (mode: DoubleRodMode) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onModeChange,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[300px] sm:w-[276px] max-h-[calc(100dvh-116px)] overflow-y-auto rounded-[26px] p-4 text-slate-900">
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

      {/* Mode Switcher */}
      <div className="mb-4 grid grid-cols-2 rounded-full bg-slate-900/[0.06] p-0.5 text-[12px] font-medium">
        {(
          [
            { id: 'no-force', label: '无外力初速' },
            { id: 'constant-force', label: '恒力拉动' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onModeChange(m.id)}
            className={`rounded-full py-1.5 transition cursor-pointer ${
              config.mode === m.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {/* Rail widths L1 & L2 */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-rose-700">左轨宽 L₁</span>
            <span className="font-semibold tabular-nums">{config.L1.toFixed(1)} m</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.4}
            max={1.2}
            step={0.1}
            value={config.L1}
            onChange={(e) => onChange({ L1: parseFloat(e.target.value) })}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-blue-700">右轨宽 L₂</span>
            <span className="font-semibold tabular-nums">{config.L2.toFixed(1)} m</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.4}
            max={1.2}
            step={0.1}
            value={config.L2}
            onChange={(e) => onChange({ L2: parseFloat(e.target.value) })}
          />
        </div>

        <div className="h-px bg-slate-900/[0.07]" />

        {/* Driving parameter */}
        {config.mode === 'no-force' ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-slate-600">杆 1 初速度 v₀</span>
              <span className="font-semibold tabular-nums">{config.v0.toFixed(1)} m/s</span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={2}
              max={10}
              step={0.5}
              value={config.v0}
              onChange={(e) => onChange({ v0: parseFloat(e.target.value) })}
            />
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-emerald-700">杆 2 恒定拉力 F</span>
              <span className="font-semibold tabular-nums">{config.pullForce.toFixed(1)} N</span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={1}
              max={6}
              step={0.5}
              value={config.pullForce}
              onChange={(e) => onChange({ pullForce: parseFloat(e.target.value) })}
            />
          </div>
        )}

        {/* Magnetic field B */}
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

        {/* Masses */}
        <div className="grid grid-cols-2 gap-3 pt-0.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">m₁</span>
              <span className="font-semibold tabular-nums">{config.m1.toFixed(1)} kg</span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={0.5}
              max={3.0}
              step={0.5}
              value={config.m1}
              onChange={(e) => onChange({ m1: parseFloat(e.target.value) })}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">m₂</span>
              <span className="font-semibold tabular-nums">{config.m2.toFixed(1)} kg</span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={0.5}
              max={3.0}
              step={0.5}
              value={config.m2}
              onChange={(e) => onChange({ m2: parseFloat(e.target.value) })}
            />
          </div>
        </div>

        {/* Resistances */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">R₁</span>
              <span className="font-semibold tabular-nums">{config.R1.toFixed(1)} Ω</span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={0.2}
              max={2.0}
              step={0.1}
              value={config.R1}
              onChange={(e) => onChange({ R1: parseFloat(e.target.value) })}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">R₂</span>
              <span className="font-semibold tabular-nums">{config.R2.toFixed(1)} Ω</span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={0.2}
              max={2.0}
              step={0.1}
              value={config.R2}
              onChange={(e) => onChange({ R2: parseFloat(e.target.value) })}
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
