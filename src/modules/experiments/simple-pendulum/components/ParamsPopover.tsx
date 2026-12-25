import React from 'react';
import { Play, X } from 'lucide-react';
import {
  MAX_RELEASE_ANGLE_DEG,
  MAX_STRING_LENGTH_M,
  MIN_RELEASE_ANGLE_DEG,
  MIN_STRING_LENGTH_M,
  SimplePendulumConfig,
} from '../types';

interface ParamsPopoverProps {
  config: SimplePendulumConfig;
  onChange: (patch: Partial<SimplePendulumConfig>) => void;
  onRelease: () => void;
  onClose: () => void;
}

const GRAVITY_OPTIONS = [9.79, 9.8, 9.81, 10.0];

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onRelease,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[320px] sm:w-[300px] rounded-[24px] p-4 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[14.5px] font-semibold tracking-tight">实验参数</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3.5 text-[12px]">
        {/* Wire length l */}
        <div>
          <div className="mb-1.5 flex items-center justify-between tabular-nums">
            <span className="font-medium text-slate-700">摆线长 l</span>
            <span className="font-semibold text-slate-900">
              {config.stringLengthM.toFixed(2)} m
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={MIN_STRING_LENGTH_M}
            max={MAX_STRING_LENGTH_M}
            step={0.02}
            value={config.stringLengthM}
            onChange={(e) => onChange({ stringLengthM: parseFloat(e.target.value) })}
          />
          <div className="mt-1 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
            <span>球半径 R = 2.0 cm</span>
            <span>有效摆长 L = {(config.stringLengthM + config.bobRadiusM).toFixed(3)} m</span>
          </div>
        </div>

        {/* Release angle theta_0 */}
        <div>
          <div className="mb-1.5 flex items-center justify-between tabular-nums">
            <span className="font-medium text-slate-700">释放角 θ₀</span>
            <span className="font-semibold text-slate-900">
              {config.releaseAngleDeg.toFixed(1)}°
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={MIN_RELEASE_ANGLE_DEG}
            max={MAX_RELEASE_ANGLE_DEG}
            step={0.5}
            value={config.releaseAngleDeg}
            onChange={(e) => onChange({ releaseAngleDeg: parseFloat(e.target.value) })}
          />
        </div>

        {/* Bob mass m */}
        <div>
          <div className="mb-1.5 flex items-center justify-between tabular-nums">
            <span className="font-medium text-slate-700">摆球质量 m</span>
            <span className="font-semibold text-slate-900">
              {Math.round(config.bobMassKg * 1000)} g
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.02}
            max={0.2}
            step={0.01}
            value={config.bobMassKg}
            onChange={(e) => onChange({ bobMassKg: parseFloat(e.target.value) })}
          />
        </div>

        {/* Gravity acceleration g */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-medium text-slate-700">当地重力加速度 g</span>
            <span className="text-[11px] text-slate-400">m/s²</span>
          </div>
          <div className="grid grid-cols-4 gap-1 rounded-full bg-slate-900/[0.05] p-1">
            {GRAVITY_OPTIONS.map((gVal) => {
              const active = Math.abs(config.gravity - gVal) < 0.001;
              return (
                <button
                  key={gVal}
                  type="button"
                  onClick={() => onChange({ gravity: gVal })}
                  className={`rounded-full py-1 text-[11.5px] font-medium transition cursor-pointer tabular-nums ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {gVal.toFixed(2)}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onRelease}
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.99] cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" />
          从 θ₀ 重新释放
        </button>
      </div>
    </div>
  );
};
