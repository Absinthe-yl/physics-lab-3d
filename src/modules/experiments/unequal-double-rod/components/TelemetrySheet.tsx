import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { buildSolutionSummary } from '../physics';
import { DoubleRodConfig, DoubleRodSnapshot } from '../types';

interface TelemetrySheetProps {
  config: DoubleRodConfig;
  snapshot: DoubleRodSnapshot;
  onClose: () => void;
}

export const TelemetrySheet: React.FC<TelemetrySheetProps> = ({
  config,
  snapshot,
  onClose,
}) => {
  const summary = useMemo(() => buildSolutionSummary(config, 72), [config]);

  const padL = 26;
  const padR = 10;
  const padT = 10;
  const padB = 20;
  const plotW = 268 - padL - padR;
  const plotH = 140 - padT - padB;

  const toX = (t: number) => padL + (t / Math.max(summary.duration, 0.01)) * plotW;
  const toY = (v: number) =>
    padT + plotH - (Math.min(Math.max(v, 0), summary.vMax) / Math.max(summary.vMax, 0.1)) * plotH;

  const pathV1 = summary.samples
    .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.v1).toFixed(1)}`)
    .join(' ');
  const pathV2 = summary.samples
    .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.v2).toFixed(1)}`)
    .join(' ');

  const cursorX = toX(snapshot.t);
  const isNoForce = config.mode === 'no-force';

  const leftMetric = isNoForce ? config.L1 * snapshot.v1 : config.L1 * snapshot.a1;
  const rightMetric = isNoForce ? config.L2 * snapshot.v2 : config.L2 * snapshot.a2;
  const diff = leftMetric - rightMetric;
  const eqMatched = Math.abs(diff) < 0.04;
  const compareSign = eqMatched ? '=' : diff > 0 ? '>' : '<';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[356px] sm:w-[348px] max-h-[calc(100dvh-110px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">数据与图像</span>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-900/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            {isNoForce ? '无外力' : '恒力拉动'}
          </span>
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

      {/* Symmetrical Rod Comparison Card */}
      <div className="relative mb-3 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        {/* Rod 1 */}
        <div className="flex flex-col items-start pr-4">
          <div className="text-[11px] font-semibold text-rose-700">
            {isNoForce ? '杆 1 L₁v₁' : '杆 1 L₁a₁'}
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {leftMetric.toFixed(2)}
            </span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            v₁ {snapshot.v1.toFixed(2)} m/s
          </div>
          <div className="text-[11px] text-slate-400">
            a₁ {snapshot.a1.toFixed(2)} m/s²
          </div>
        </div>

        {/* Center Hairline + Comparator Pill */}
        <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
          <div className="h-full w-px bg-slate-900/[0.08]" />
          <span
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold shadow-xs ring-1 ${
              eqMatched
                ? 'bg-emerald-50 text-emerald-600 ring-emerald-200/80'
                : 'bg-white text-slate-600 ring-slate-200/90'
            }`}
          >
            {compareSign}
          </span>
        </div>

        {/* Rod 2 */}
        <div className="flex flex-col items-end pl-4 text-right">
          <div className="text-[11px] font-semibold text-blue-700">
            {isNoForce ? '杆 2 L₂v₂' : '杆 2 L₂a₂'}
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {rightMetric.toFixed(2)}
            </span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            v₂ {snapshot.v2.toFixed(2)} m/s
          </div>
          <div className="text-[11px] text-slate-400">
            a₂ {snapshot.a2.toFixed(2)} m/s²
          </div>
        </div>
      </div>

      {/* Live v-t Curve */}
      <div className="mb-3 rounded-[20px] bg-white/55 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-rose-700">v₁(t)</span>
            <span className="font-semibold text-blue-700">v₂(t)</span>
          </div>
          <span className="tabular-nums">
            t = {snapshot.t.toFixed(2)} s
          </span>
        </div>

        <svg viewBox="0 0 268 140" className="w-full overflow-visible">
          {[0.25, 0.5, 0.75, 1].map((f) => {
            const gy = padT + (1 - f) * plotH;
            return (
              <line
                key={f}
                x1={padL}
                y1={gy}
                x2={padL + plotW}
                y2={gy}
                stroke="rgba(15,23,42,0.06)"
                strokeWidth="1"
              />
            );
          })}

          <line
            x1={padL}
            y1={padT + plotH}
            x2={padL + plotW}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />

          {/* Steady-state asymptotes in no-force mode */}
          {isNoForce && (
            <>
              <line
                x1={padL}
                y1={toY(summary.v1Steady)}
                x2={padL + plotW}
                y2={toY(summary.v1Steady)}
                stroke="#be123c"
                strokeWidth="1"
                strokeDasharray="3 3"
                opacity="0.45"
              />
              <line
                x1={padL}
                y1={toY(summary.v2Steady)}
                x2={padL + plotW}
                y2={toY(summary.v2Steady)}
                stroke="#2563eb"
                strokeWidth="1"
                strokeDasharray="3 3"
                opacity="0.45"
              />
            </>
          )}

          {/* Velocity curves */}
          <path d={pathV1} fill="none" stroke="#be123c" strokeWidth="2" strokeLinecap="round" />
          <path d={pathV2} fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" />

          {/* Current time cursor */}
          <line
            x1={cursorX}
            y1={padT}
            x2={cursorX}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
            strokeDasharray="3 2"
          />
          <circle
            cx={cursorX}
            cy={toY(snapshot.v1)}
            r={3.5}
            fill="#be123c"
            stroke="#ffffff"
            strokeWidth="1.4"
          />
          <circle
            cx={cursorX}
            cy={toY(snapshot.v2)}
            r={3.5}
            fill="#2563eb"
            stroke="#ffffff"
            strokeWidth="1.4"
          />

          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            {summary.vMax.toFixed(0)}
          </text>
          <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#64748b">
            {summary.duration.toFixed(1)} s
          </text>
        </svg>
      </div>

      {/* Circuit & Energy Metrics */}
      <div className="mb-3 grid grid-cols-3 gap-2 tabular-nums">
        <div className="rounded-2xl bg-white/60 px-2.5 py-2 text-center ring-1 ring-white/80">
          <div className="text-[10.5px] font-medium text-slate-500">感应电流 I</div>
          <div className="mt-0.5 text-[14.5px] font-semibold text-amber-700">
            {Math.abs(snapshot.currentA).toFixed(2)} A
          </div>
        </div>
        <div className="rounded-2xl bg-white/60 px-2.5 py-2 text-center ring-1 ring-white/80">
          <div className="text-[10.5px] font-medium text-slate-500">电荷量 q</div>
          <div className="mt-0.5 text-[14.5px] font-semibold text-slate-900">
            {Math.abs(snapshot.chargeC).toFixed(2)} C
          </div>
        </div>
        <div className="rounded-2xl bg-white/60 px-2.5 py-2 text-center ring-1 ring-white/80">
          <div className="text-[10.5px] font-medium text-slate-500">焦耳热 Q</div>
          <div className="mt-0.5 text-[14.5px] font-semibold text-slate-900">
            {snapshot.heatJ.toFixed(2)} J
          </div>
        </div>
      </div>

      {/* Key Invariant & Ampère Force Comparison */}
      <div className="space-y-1.5 rounded-2xl bg-white/55 px-3.5 py-2.5 text-[11.5px] ring-1 ring-white/80 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">安培力大小</span>
          <span className="font-medium text-slate-800">
            F<sub className="text-[9px]">A1</sub> {Math.abs(snapshot.ampere1N).toFixed(2)} N / F<sub className="text-[9px]">A2</sub> {Math.abs(snapshot.ampere2N).toFixed(2)} N
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">系统总动量 p₁+p₂</span>
          <span className="font-medium text-slate-800">
            {snapshot.totalMomentum.toFixed(2)} kg m/s
          </span>
        </div>
        {isNoForce ? (
          <div className="flex items-center justify-between">
            <span className="text-slate-500">守恒量 m₁L₂v₁+m₂L₁v₂</span>
            <span className="font-semibold text-emerald-700">
              {snapshot.weightedMomentum.toFixed(2)}
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <span className="text-slate-500">稳定加速度比 a₁/a₂</span>
            <span className="font-semibold text-emerald-700">
              {(summary.a1Steady / Math.max(summary.a2Steady, 1e-4)).toFixed(2)} (= L₂/L₁)
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
