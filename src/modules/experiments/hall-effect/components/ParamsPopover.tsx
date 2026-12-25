import React from 'react';
import { RefreshCw, X } from 'lucide-react';
import {
  HALL_MAX_D_MM,
  HALL_MIN_D_MM,
  HallEffectConfig,
  MagneticDir,
} from '../types';

interface ParamsPopoverProps {
  config: HallEffectConfig;
  onChange: (patch: Partial<HallEffectConfig>) => void;
  onReplayBuildup: () => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onReplayBuildup,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[316px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">装置参数</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-4 tabular-nums">
        {/* Magnetic field direction */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">磁场方向 B</span>
            <span className="font-semibold text-emerald-700">
              {config.magneticDir === 'down' ? '竖直向下 ↓' : '竖直向上 ↑'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-full bg-slate-900/[0.06] p-1 text-[12px] font-medium">
            {([
              { id: 'down' as MagneticDir, label: '竖直向下 ↓' },
              { id: 'up' as MagneticDir, label: '竖直向上 ↑' },
            ]).map((dir) => (
              <button
                key={dir.id}
                type="button"
                onClick={() => onChange({ magneticDir: dir.id })}
                className={`rounded-full py-1.5 transition cursor-pointer ${
                  config.magneticDir === dir.id
                    ? 'bg-white font-semibold text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {dir.label}
              </button>
            ))}
          </div>
        </div>

        {/* Conductor slab thickness d */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">导体板厚度 d</span>
            <span className="font-semibold text-slate-900">
              {config.thicknessMm.toFixed(1)} mm
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={HALL_MIN_D_MM}
            max={HALL_MAX_D_MM}
            step={0.2}
            value={config.thicknessMm}
            onChange={(e) => onChange({ thicknessMm: parseFloat(e.target.value) })}
            aria-label="导体板厚度"
          />
          <div className="mt-1 flex justify-between text-[10.5px] text-slate-400">
            <span>薄板 1.0 mm (U_H 更大)</span>
            <span>厚板 4.0 mm</span>
          </div>
        </div>

        {/* Replay transient deflection buildup */}
        <button
          type="button"
          onClick={onReplayBuildup}
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          重演载流子偏转建立过程
        </button>
      </div>
    </div>
  );
};
