import React from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { ExperimentRecord, LeverConfig, LeverTelemetry } from '../types';

interface DataSheetProps {
  config: LeverConfig;
  telemetry: LeverTelemetry;
  records: ExperimentRecord[];
  onGravityChange: (g: 9.8 | 10) => void;
  onRecord: () => void;
  onClearRecords: () => void;
  onDeleteRecord: (id: number) => void;
  onClose: () => void;
}

const CHART_MAX = 65;

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  records,
  onGravityChange,
  onRecord,
  onClearRecords,
  onDeleteRecord,
  onClose,
}) => {
  const padL = 28;
  const padR = 12;
  const padT = 12;
  const padB = 22;
  const plotW = 256 - padL - padR;
  const plotH = 152 - padT - padB;

  const toX = (v: number) => padL + (Math.min(v, CHART_MAX) / CHART_MAX) * plotW;
  const toY = (v: number) => padT + plotH - (Math.min(v, CHART_MAX) / CHART_MAX) * plotH;

  const liveX = toX(telemetry.leftTorqueNcm);
  const liveY = toY(telemetry.rightTorqueNcm);

  const isBalanced = telemetry.status === 'balanced';
  const compareSign = isBalanced
    ? '='
    : telemetry.leftTorqueNcm > telemetry.rightTorqueNcm
      ? '>'
      : '<';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[356px] sm:w-[340px] max-h-[calc(100dvh-110px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">数据与图像</span>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full bg-slate-900/[0.06] p-0.5 text-[11px] font-medium">
            {([10, 9.8] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onGravityChange(g)}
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

      {/* Apple-style Symmetrical Torque Comparison Card */}
      <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/62 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        {/* Left Torque Column */}
        <div className="flex flex-col items-start pr-4">
          <div className="text-[11px] font-semibold text-rose-700">
            左力矩 F₁L₁
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.leftTorqueNcm.toFixed(1)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">N cm</span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            {telemetry.leftForceN.toFixed(2)} N × {telemetry.leftArmCm.toFixed(1)} cm
          </div>
        </div>

        {/* Center Hairline + Floating Comparator Pill */}
        <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
          <div className="h-full w-px bg-slate-900/[0.08]" />
          <span
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold shadow-xs ring-1 ${
              isBalanced
                ? 'bg-emerald-50 text-emerald-600 ring-emerald-200/80'
                : 'bg-white text-slate-600 ring-slate-200/90'
            }`}
          >
            {compareSign}
          </span>
        </div>

        {/* Right Torque Column */}
        <div className="flex flex-col items-end pl-4 text-right">
          <div className="text-[11px] font-semibold text-blue-700">
            右力矩 F₂L₂
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.rightTorqueNcm.toFixed(1)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">N cm</span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            {telemetry.rightForceN.toFixed(2)} N × {telemetry.rightArmCm.toFixed(1)} cm
          </div>
        </div>
      </div>

      {/* Minimal SVG Torque Chart */}
      <div className="mb-4 rounded-[20px] bg-white/55 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
          <span>F₂L₂ — F₁L₁</span>
          <span className="tabular-nums">
            {isBalanced ? '水平平衡' : `倾角 ${Math.abs(telemetry.thetaDeg).toFixed(1)}°`}
          </span>
        </div>

        <svg viewBox="0 0 256 152" className="w-full overflow-visible">
          {[0.25, 0.5, 0.75, 1].map((f) => {
            const gx = padL + f * plotW;
            const gy = padT + (1 - f) * plotH;
            return (
              <g key={f}>
                <line x1={padL} y1={gy} x2={padL + plotW} y2={gy} stroke="rgba(15,23,42,0.06)" strokeWidth="1" />
                <line x1={gx} y1={padT} x2={gx} y2={padT + plotH} stroke="rgba(15,23,42,0.06)" strokeWidth="1" />
              </g>
            );
          })}

          <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="rgba(15,23,42,0.28)" strokeWidth="1.2" />
          <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="rgba(15,23,42,0.28)" strokeWidth="1.2" />

          <line
            x1={padL}
            y1={padT + plotH}
            x2={padL + plotW}
            y2={padT}
            stroke="#2563eb"
            strokeWidth="1.4"
            strokeDasharray="4 3"
            opacity="0.65"
          />

          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9.5" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9.5" fill="#64748b">
            {CHART_MAX}
          </text>
          <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9.5" fill="#64748b">
            {CHART_MAX}
          </text>

          {records.map((r) => (
            <circle
              key={r.id}
              cx={toX(r.leftTorqueNcm)}
              cy={toY(r.rightTorqueNcm)}
              r={3.6}
              fill={r.balanced ? '#059669' : '#64748b'}
              stroke="#ffffff"
              strokeWidth="1.4"
            />
          ))}

          <circle
            cx={liveX}
            cy={liveY}
            r={7}
            fill={isBalanced ? '#10b981' : '#be123c'}
            opacity="0.18"
          />
          <circle
            cx={liveX}
            cy={liveY}
            r={3.8}
            fill={isBalanced ? '#059669' : '#be123c'}
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Record Action */}
      <button
        type="button"
        onClick={onRecord}
        className="flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-900 py-2.5 text-[13px] font-medium text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
      >
        <Plus className="h-4 w-4" />
        记录当前数据
      </button>

      {/* Compact Recorded List */}
      {records.length > 0 && (
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>已记录 {records.length} 组</span>
            <button
              type="button"
              onClick={onClearRecords}
              className="text-slate-400 transition hover:text-rose-600 cursor-pointer"
            >
              清空
            </button>
          </div>
          <div className="lab-scroll max-h-[144px] space-y-1 overflow-y-auto pr-0.5">
            {records.map((r, i) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl bg-white/55 px-3 py-1.5 text-[12px] tabular-nums ring-1 ring-white/70"
              >
                <span className="text-slate-400">#{i + 1}</span>
                <span className="font-medium text-rose-700">{r.leftTorqueNcm.toFixed(1)}</span>
                <span className="text-slate-400">{r.balanced ? '=' : '≠'}</span>
                <span className="font-medium text-blue-700">{r.rightTorqueNcm.toFixed(1)}</span>
                <button
                  type="button"
                  onClick={() => onDeleteRecord(r.id)}
                  aria-label="删除"
                  className="text-slate-300 transition hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
