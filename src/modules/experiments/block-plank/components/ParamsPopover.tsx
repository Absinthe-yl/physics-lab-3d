import React from 'react';
import { X } from 'lucide-react';
import { BlockPlankConfig } from '../types';

interface ParamsPopoverProps {
  config: BlockPlankConfig;
  onChange: (patch: Partial<BlockPlankConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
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
        {/* Upper block A mass m */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">物块质量 m</span>
            <span className="font-semibold text-rose-700">
              {config.blockMassKg.toFixed(1)} kg
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.5}
            max={3.0}
            step={0.1}
            value={config.blockMassKg}
            onChange={(e) => onChange({ blockMassKg: parseFloat(e.target.value) })}
          />
        </div>

        {/* Lower plank B mass M */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">木板质量 M</span>
            <span className="font-semibold text-blue-700">
              {config.plankMassKg.toFixed(1)} kg
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.3}
            max={2.0}
            step={0.1}
            value={config.plankMassKg}
            onChange={(e) => onChange({ plankMassKg: parseFloat(e.target.value) })}
          />
        </div>

        {/* Friction between A and B μ₁ */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">板间动摩擦因数 μ₁</span>
            <span className="font-semibold text-slate-900">
              {config.mu1.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.05}
            max={0.5}
            step={0.01}
            value={config.mu1}
            onChange={(e) => onChange({ mu1: parseFloat(e.target.value) })}
          />
        </div>

        {/* Friction between B and ground μ₂ */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">地面动摩擦因数 μ₂</span>
            <span className="font-semibold text-slate-900">
              {config.mu2.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.0}
            max={0.25}
            step={0.01}
            value={config.mu2}
            onChange={(e) => onChange({ mu2: parseFloat(e.target.value) })}
          />
        </div>

        {/* Plank length L */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">木板长度 L</span>
            <span className="font-semibold text-slate-900">
              {config.plankLengthM.toFixed(1)} m
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={1.6}
            max={3.0}
            step={0.1}
            value={config.plankLengthM}
            onChange={(e) => onChange({ plankLengthM: parseFloat(e.target.value) })}
          />
        </div>
      </div>
    </div>
  );
};
