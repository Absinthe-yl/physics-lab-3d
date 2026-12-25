import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { DEFAULT_EXAM_PARAMS, ExamParams } from '../types';

interface ParamsPopoverProps {
  params: ExamParams;
  onChange: (patch: Partial<ExamParams>) => void;
  onResetExamDefaults: () => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  params,
  onChange,
  onResetExamDefaults,
  onClose,
}) => {
  const isDefault =
    Math.abs(params.Ep - DEFAULT_EXAM_PARAMS.Ep) < 1e-4 &&
    Math.abs(params.omega - DEFAULT_EXAM_PARAMS.omega) < 1e-4 &&
    Math.abs(params.mu3 - DEFAULT_EXAM_PARAMS.mu3) < 1e-4 &&
    Math.abs(params.H - DEFAULT_EXAM_PARAMS.H) < 1e-4;

  const v0 = params.omega * params.r;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[320px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">题目参数</span>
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
        {/* Ep */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">弹簧弹性势能 Eₚ</span>
            <span className="font-semibold text-slate-900">{params.Ep.toFixed(1)} J</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={2.4}
            max={6.6}
            step={0.1}
            value={params.Ep}
            onChange={(e) => onChange({ Ep: parseFloat(e.target.value) })}
          />
        </div>

        {/* omega */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">
              滚轮角速度 ω（v₀ {v0.toFixed(2)} m/s）
            </span>
            <span className="font-semibold text-rose-700">{params.omega.toFixed(0)} rad/s</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={12}
            max={46}
            step={1}
            value={params.omega}
            onChange={(e) => onChange({ omega: parseFloat(e.target.value) })}
          />
        </div>

        {/* mu3 */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">地面动摩擦因数 μ₃</span>
            <span className="font-semibold text-blue-700">{params.mu3.toFixed(2)}</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.04}
            max={0.24}
            step={0.01}
            value={params.mu3}
            onChange={(e) => onChange({ mu3: parseFloat(e.target.value) })}
          />
        </div>

        {/* H */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">高台高度 H</span>
            <span className="font-semibold text-slate-900">{params.H.toFixed(2)} m</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.45}
            max={1.15}
            step={0.05}
            value={params.H}
            onChange={(e) => onChange({ H: parseFloat(e.target.value) })}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={onResetExamDefaults}
        disabled={isDefault}
        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2 text-[12.5px] font-medium text-white transition hover:bg-slate-800 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        恢复原题参数
      </button>
    </div>
  );
};
