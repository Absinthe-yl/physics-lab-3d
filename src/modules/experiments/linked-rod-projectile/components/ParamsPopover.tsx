import React from 'react';
import { X } from 'lucide-react';
import {
  INCLINE_MAX_THETA_DEG,
  INCLINE_MIN_THETA_DEG,
  LinkedRodProjectileConfig,
  ROD_MAX_THETA_DEG,
  ROD_MIN_THETA_DEG,
} from '../types';

interface ParamsPopoverProps {
  config: LinkedRodProjectileConfig;
  onChange: (patch: Partial<LinkedRodProjectileConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const isRod = config.mode === 'rod';

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[316px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">装置参数</span>
        <div className="flex items-center gap-2">
          {!isRod && (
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
          )}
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
        {isRod ? (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">杆与竖直墙夹角 θ</span>
                <span className="font-semibold text-emerald-700">
                  {config.rodThetaDeg.toFixed(1)}°
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={ROD_MIN_THETA_DEG}
                max={ROD_MAX_THETA_DEG}
                step={0.5}
                value={config.rodThetaDeg}
                onChange={(e) => onChange({ rodThetaDeg: parseFloat(e.target.value) })}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">底端滑块速度 v₂</span>
                <span className="font-semibold text-blue-700">
                  {config.sliderSpeedV2.toFixed(1)} m/s
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={0.5}
                max={5.0}
                step={0.1}
                value={config.sliderSpeedV2}
                onChange={(e) => onChange({ sliderSpeedV2: parseFloat(e.target.value) })}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">轻杆长度 L</span>
                <span className="font-semibold text-slate-900">
                  {config.rodLengthM.toFixed(2)} m
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={1.5}
                max={2.4}
                step={0.05}
                value={config.rodLengthM}
                onChange={(e) => onChange({ rodLengthM: parseFloat(e.target.value) })}
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">斜面倾角 θ</span>
                <span className="font-semibold text-blue-700">
                  {config.inclineThetaDeg.toFixed(1)}°
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={INCLINE_MIN_THETA_DEG}
                max={INCLINE_MAX_THETA_DEG}
                step={0.5}
                value={config.inclineThetaDeg}
                onChange={(e) => onChange({ inclineThetaDeg: parseFloat(e.target.value) })}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">水平初速度 v₀</span>
                <span className="font-semibold text-rose-700">
                  {config.launchSpeedV0.toFixed(1)} m/s
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={2.0}
                max={8.0}
                step={0.1}
                value={config.launchSpeedV0}
                onChange={(e) => onChange({ launchSpeedV0: parseFloat(e.target.value) })}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
