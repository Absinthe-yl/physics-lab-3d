import React from 'react';
import { Scale, X } from 'lucide-react';
import { LeverConfig, MAX_NUT_MM } from '../types';

interface LevelPopoverProps {
  config: LeverConfig;
  onChange: (patch: Partial<LeverConfig>) => void;
  onLevelPractice: () => void;
  onClose: () => void;
}

export const LevelPopover: React.FC<LevelPopoverProps> = ({
  config,
  onChange,
  onLevelPractice,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[300px] sm:w-[248px] rounded-[26px] p-4 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[13.5px] font-semibold">调平螺母</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-slate-500">左螺母</span>
            <span className="font-semibold tabular-nums">{config.leftNutMm} mm</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0}
            max={MAX_NUT_MM}
            step={1}
            value={config.leftNutMm}
            onChange={(e) => onChange({ leftNutMm: parseFloat(e.target.value) })}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-slate-500">右螺母</span>
            <span className="font-semibold tabular-nums">{config.rightNutMm} mm</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0}
            max={MAX_NUT_MM}
            step={1}
            value={config.rightNutMm}
            onChange={(e) => onChange({ rightNutMm: parseFloat(e.target.value) })}
          />
        </div>

        <button
          type="button"
          onClick={onLevelPractice}
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900/[0.07] py-2 text-[12px] font-medium text-slate-800 transition hover:bg-slate-900/[0.12] active:scale-[0.98] cursor-pointer"
        >
          <Scale className="h-3.5 w-3.5" />
          空杆失衡练习
        </button>
      </div>
    </div>
  );
};
