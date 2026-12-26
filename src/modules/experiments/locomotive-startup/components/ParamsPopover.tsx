import React from 'react';
import { X } from 'lucide-react';
import { LocomotiveConfig, LocomotiveSolution } from '../types';

interface ParamsPopoverProps {
  config: LocomotiveConfig;
  solution: LocomotiveSolution;
  onChange: (patch: Partial<LocomotiveConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  solution,
  onChange,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[320px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">机车参数</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3.5 tabular-nums">
        {/* Rated Power P_rated */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">
              额定功率 P<sub>额</sub>
            </span>
            <span className="font-semibold text-amber-700">{config.ratedPowerKw} kW</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={40}
            max={100}
            step={5}
            value={config.ratedPowerKw}
            onChange={(e) => onChange({ ratedPowerKw: parseFloat(e.target.value) })}
          />
        </div>

        {/* Constant Resistance f */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">恒定阻力 f</span>
            <span className="font-semibold text-slate-900">{config.resistanceN} N</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={1000}
            max={4000}
            step={200}
            value={config.resistanceN}
            onChange={(e) => onChange({ resistanceN: parseFloat(e.target.value) })}
          />
        </div>

        {/* Locomotive Mass m */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">机车质量 m</span>
            <span className="font-semibold text-slate-900">
              {config.massKg} kg ({(config.massKg / 1000).toFixed(1)} t)
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={1000}
            max={4000}
            step={200}
            value={config.massKg}
            onChange={(e) => onChange({ massKg: parseFloat(e.target.value) })}
          />
        </div>

        {/* Target Acceleration a0 (const-accel mode) */}
        {config.mode === 'const-accel' && (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-slate-700">
                匀加速目标 a<sub>0</sub>
              </span>
              <span className="font-semibold text-rose-700">
                {config.targetAccel.toFixed(1)} m/s²
              </span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={0.5}
              max={2.0}
              step={0.1}
              value={config.targetAccel}
              onChange={(e) => onChange({ targetAccel: parseFloat(e.target.value) })}
            />
          </div>
        )}
      </div>

      {/* Live Derived Key Values */}
      <div className="mt-4 flex items-center justify-between rounded-2xl bg-white/60 px-3 py-2 text-[11.5px] text-slate-600 ring-1 ring-white/80 tabular-nums">
        <span>
          v<sub>m</sub> = <strong className="text-slate-900">{solution.vm.toFixed(1)} m/s</strong>
        </span>
        {config.mode === 'const-accel' && (
          <span>
            t₁ = <strong className="text-rose-700">{solution.t1.toFixed(1)} s</strong>   v₁ ={' '}
            <strong className="text-slate-900">{solution.v1.toFixed(1)} m/s</strong>
          </span>
        )}
      </div>
    </div>
  );
};
