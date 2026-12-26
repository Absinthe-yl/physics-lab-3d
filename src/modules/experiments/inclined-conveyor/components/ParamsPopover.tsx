import React from 'react';
import { X } from 'lucide-react';
import { InclinedConveyorConfig } from '../types';

interface ParamsPopoverProps {
  config: InclinedConveyorConfig;
  onChange: (patch: Partial<InclinedConveyorConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const tanTheta = Math.tan((config.angleDeg * Math.PI) / 180);
  const canGrip = config.mu > tanTheta;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[318px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">装置参数</span>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full bg-slate-900/[0.06] p-0.5 text-[11px] font-medium">
            {([10, 9.8] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onChange({ gravity: g })}
                className={`rounded-full px-2.5 py-0.5 tabular-nums transition cursor-pointer ${
                  config.gravity === g
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                g={g}
              </button>
            ))}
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
      </div>

      <div className="space-y-3.5 tabular-nums">
        {/* Incline angle θ */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">斜面倾角 θ</span>
            <span className="font-semibold text-slate-900">{config.angleDeg.toFixed(0)}°</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={15}
            max={38}
            step={1}
            value={config.angleDeg}
            onChange={(e) => onChange({ angleDeg: parseFloat(e.target.value) })}
          />
        </div>

        {/* Belt upward speed v_belt */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">传送带速度 v<sub>带</sub></span>
            <span className="font-semibold text-sky-700">{config.beltSpeed.toFixed(1)} m/s</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={1.0}
            max={4.0}
            step={0.1}
            value={config.beltSpeed}
            onChange={(e) => onChange({ beltSpeed: parseFloat(e.target.value) })}
          />
        </div>

        {/* Initial velocity v0 */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">物块初速度 v₀</span>
            <span className="font-semibold text-rose-700">
              {config.initialVelocity > 0
                ? `+${config.initialVelocity.toFixed(1)}`
                : config.initialVelocity.toFixed(1)}{' '}
              m/s
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={-1.0}
            max={1.0}
            step={0.1}
            value={config.initialVelocity}
            onChange={(e) => onChange({ initialVelocity: parseFloat(e.target.value) })}
          />
        </div>

        {/* Friction coefficient μ */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">动摩擦因数 μ</span>
            <span className={`font-semibold ${canGrip ? 'text-emerald-700' : 'text-amber-700'}`}>
              {config.mu.toFixed(3)} ({canGrip ? '>' : '≤'} tanθ {tanTheta.toFixed(2)})
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.3}
            max={1.0}
            step={0.01}
            value={config.mu}
            onChange={(e) => onChange({ mu: parseFloat(e.target.value) })}
          />
        </div>

        {/* Block mass m */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">物块质量 m</span>
            <span className="font-semibold text-slate-900">{config.massKg.toFixed(1)} kg</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.5}
            max={3.0}
            step={0.1}
            value={config.massKg}
            onChange={(e) => onChange({ massKg: parseFloat(e.target.value) })}
          />
        </div>
      </div>
    </div>
  );
};
