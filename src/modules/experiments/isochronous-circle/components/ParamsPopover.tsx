import React from 'react';
import { X } from 'lucide-react';
import {
  CIRCLE_MAX_ANGLE_DEG,
  CIRCLE_MAX_RADIUS_M,
  CIRCLE_MIN_ANGLE_DEG,
  CIRCLE_MIN_RADIUS_M,
  IsochronousConfig,
  SAME_BASE_MAX_ANGLE_DEG,
  SAME_BASE_MAX_M,
  SAME_BASE_MIN_ANGLE_DEG,
  SAME_BASE_MIN_M,
} from '../types';

interface ParamsPopoverProps {
  config: IsochronousConfig;
  onChange: (patch: Partial<IsochronousConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const isCircle = config.mode === 'circle';
  const minAng = isCircle ? CIRCLE_MIN_ANGLE_DEG : SAME_BASE_MIN_ANGLE_DEG;
  const maxAng = isCircle ? CIRCLE_MAX_ANGLE_DEG : SAME_BASE_MAX_ANGLE_DEG;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[316px] rounded-[26px] p-4 sm:p-5 text-slate-900">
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
        {isCircle ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-slate-700">圆环半径 R</span>
              <span className="font-semibold text-slate-900">
                {config.radiusM.toFixed(2)} m
              </span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={CIRCLE_MIN_RADIUS_M}
              max={CIRCLE_MAX_RADIUS_M}
              step={0.05}
              value={config.radiusM}
              onChange={(e) => onChange({ radiusM: parseFloat(e.target.value) })}
            />
          </div>
        ) : (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-slate-700">公共水平底边 d</span>
              <span className="font-semibold text-slate-900">
                {config.baseM.toFixed(2)} m
              </span>
            </div>
            <input
              type="range"
              className="ios-slider w-full"
              min={SAME_BASE_MIN_M}
              max={SAME_BASE_MAX_M}
              step={0.1}
              value={config.baseM}
              onChange={(e) => onChange({ baseM: parseFloat(e.target.value) })}
            />
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">
              {isCircle ? '中轨倾角 θ₂ (与竖直夹角)' : '中轨倾角 θ₂ (与水平夹角)'}
            </span>
            <span className="font-semibold text-blue-700">
              {config.middleAngleDeg.toFixed(1)}°
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={minAng}
            max={maxAng}
            step={0.5}
            value={config.middleAngleDeg}
            onChange={(e) => onChange({ middleAngleDeg: parseFloat(e.target.value) })}
          />
        </div>
      </div>
    </div>
  );
};
