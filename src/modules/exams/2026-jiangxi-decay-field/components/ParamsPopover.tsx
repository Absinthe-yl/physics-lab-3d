import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { DEFAULT_DECAY_PARAMS, DecayExamParams, TimeScaleMode } from '../types';

interface ParamsPopoverProps {
  params: DecayExamParams;
  onChange: (patch: Partial<DecayExamParams>) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  params,
  onChange,
  onResetDefaults,
  onClose,
}) => {
  const isDefault =
    params.thetaDeg === DEFAULT_DECAY_PARAMS.thetaDeg &&
    Math.abs(params.bRatio - DEFAULT_DECAY_PARAMS.bRatio) < 1e-3 &&
    Math.abs(params.eRatio - DEFAULT_DECAY_PARAMS.eRatio) < 1e-3 &&
    params.timeMode === DEFAULT_DECAY_PARAMS.timeMode;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[320px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">场强与角度调节</span>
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
        {/* Launch angle theta */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">入射夹角 θ</span>
            <span className="font-semibold text-slate-900">{params.thetaDeg}°</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={35}
            max={70}
            step={1}
            value={params.thetaDeg}
            onChange={(e) => onChange({ thetaDeg: parseInt(e.target.value, 10) })}
          />
        </div>

        {/* Magnetic field ratio B/B0 */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">磁感应强度 B / B₀</span>
            <span className="font-semibold text-rose-700">{params.bRatio.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.7}
            max={1.4}
            step={0.05}
            value={params.bRatio}
            onChange={(e) => onChange({ bRatio: parseFloat(e.target.value) })}
          />
        </div>

        {/* Electric field ratio E/E0 */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">电场强度 E / E₀</span>
            <span className="font-semibold text-blue-700">{params.eRatio.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.7}
            max={1.4}
            step={0.05}
            value={params.eRatio}
            onChange={(e) => onChange({ eRatio: parseFloat(e.target.value) })}
          />
        </div>

        {/* Time scale mode */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">双粒子时间比例</span>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-full bg-slate-900/[0.06] p-1 text-[11.5px] font-medium">
            {([
              { id: 'synced' as TimeScaleMode, label: '同步对照' },
              { id: 'realtime' as TimeScaleMode, label: '真实速比 58.5:1' },
            ]).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ timeMode: opt.id })}
                className={`rounded-full py-1.5 text-center transition cursor-pointer ${
                  params.timeMode === opt.id
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onResetDefaults}
        disabled={isDefault}
        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12.5px] font-medium text-white transition hover:bg-slate-800 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        恢复临界相切条件
      </button>
    </div>
  );
};
