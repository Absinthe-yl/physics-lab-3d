import React from 'react';
import { Play, X } from 'lucide-react';
import {
  BungeeConfig,
  BungeeCriticalMetrics,
  K_MAX_NM,
  K_MIN_NM,
  L0_MAX_M,
  L0_MIN_M,
  MASS_MAX_KG,
  MASS_MIN_KG,
} from '../types';

interface ParamsPopoverProps {
  config: BungeeConfig;
  metrics: BungeeCriticalMetrics;
  onChange: (patch: Partial<BungeeConfig>) => void;
  onJumpDepth: (xM: number) => void;
  onDropFromOrigin: () => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  metrics,
  onChange,
  onJumpDepth,
  onDropFromOrigin,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[320px] sm:w-[306px] rounded-[24px] p-4 text-slate-900">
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
        {/* Natural length l₀ */}
        <div>
          <div className="mb-1.5 flex items-center justify-between tabular-nums">
            <span className="font-medium text-slate-700">原长 l₀</span>
            <span className="font-semibold text-slate-900">
              {config.l0.toFixed(2)} m
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={L0_MIN_M}
            max={L0_MAX_M}
            step={0.05}
            value={config.l0}
            onChange={(e) => onChange({ l0: parseFloat(e.target.value) })}
          />
        </div>

        {/* Stiffness k */}
        <div>
          <div className="mb-1.5 flex items-center justify-between tabular-nums">
            <span className="font-medium text-slate-700">劲度系数 k</span>
            <span className="font-semibold text-slate-900">
              {config.k.toFixed(0)} N/m
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={K_MIN_NM}
            max={K_MAX_NM}
            step={1}
            value={config.k}
            onChange={(e) => onChange({ k: parseFloat(e.target.value) })}
          />
        </div>

        {/* Mass m */}
        <div>
          <div className="mb-1.5 flex items-center justify-between tabular-nums">
            <span className="font-medium text-slate-700">质量 m</span>
            <span className="font-semibold text-slate-900">
              {config.m.toFixed(1)} kg
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={MASS_MIN_KG}
            max={MASS_MAX_KG}
            step={0.1}
            value={config.m}
            onChange={(e) => onChange({ m: parseFloat(e.target.value) })}
          />
        </div>

        {/* Quick critical state jump chips */}
        <div className="border-t border-slate-900/[0.08] pt-3">
          <div className="mb-2 text-[11px] font-medium text-slate-500">
            临界位置一键定位
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onJumpDepth(metrics.l0)}
              className="rounded-full bg-amber-500/12 px-2 py-1.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/20 active:scale-95 cursor-pointer"
            >
              绳绷直 l₀
            </button>
            <button
              type="button"
              onClick={() => onJumpDepth(metrics.xEq)}
              className="rounded-full bg-emerald-500/12 px-2 py-1.5 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-500/20 active:scale-95 cursor-pointer"
            >
              速度最大 a=0
            </button>
            <button
              type="button"
              onClick={() => onJumpDepth(metrics.xBottom)}
              className="rounded-full bg-rose-500/12 px-2 py-1.5 text-[11px] font-semibold text-rose-800 transition hover:bg-rose-500/20 active:scale-95 cursor-pointer"
            >
              最低点
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onDropFromOrigin}
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-[0.99] cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" />
          从 O 点静止释放
        </button>
      </div>
    </div>
  );
};
