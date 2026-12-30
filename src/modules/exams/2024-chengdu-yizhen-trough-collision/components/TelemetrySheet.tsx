import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { TroughCollisionSolver } from '../solver';
import { H_PHYS, TroughSimState } from '../types';

interface TelemetrySheetProps {
  solver: TroughCollisionSolver;
  state: TroughSimState;
  onSeek: (t: number) => void;
  onClose: () => void;
}

const SVG_W = 312;
const SVG_H = 148;
const PAD_L = 34;
const PAD_R = 12;
const PAD_T = 12;
const PAD_B = 22;

export const TelemetrySheet: React.FC<TelemetrySheetProps> = ({
  solver,
  state,
  onSeek,
  onClose,
}) => {
  const { summary } = solver;
  const dur = Math.max(summary.totalDuration, 0.1);
  const plotW = SVG_W - PAD_L - PAD_R;
  const plotH = SVG_H - PAD_T - PAD_B;

  const vMax = summary.mode === 'q1' ? 2 : summary.mode === 'q2' ? 3.0 : 8.5;

  const { pathVa, pathVb, pathYa, pathYb } = useMemo(() => {
    const N = 160;
    const ptsVa: string[] = [];
    const ptsVb: string[] = [];
    const ptsYa: string[] = [];
    const ptsYb: string[] = [];

    for (let i = 0; i <= N; i++) {
      const t = (i / N) * dur;
      const st = solver.sample(t);
      const x = PAD_L + (t / dur) * plotW;

      const yVa = PAD_T + plotH * (1 - Math.min(st.vyA, vMax) / vMax);
      ptsVa.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yVa.toFixed(1)}`);

      const yYa = PAD_T + plotH * (Math.max(0, Math.min(st.yA, H_PHYS)) / H_PHYS);
      ptsYa.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yYa.toFixed(1)}`);

      if (summary.hasBallB) {
        const yVb = PAD_T + plotH * (1 - Math.min(st.vyB, vMax) / vMax);
        ptsVb.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yVb.toFixed(1)}`);

        const yYb = PAD_T + plotH * (Math.max(0, Math.min(st.yB, H_PHYS)) / H_PHYS);
        ptsYb.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yYb.toFixed(1)}`);
      }
    }

    return {
      pathVa: ptsVa.join(' '),
      pathVb: ptsVb.join(' '),
      pathYa: ptsYa.join(' '),
      pathYb: ptsYb.join(' '),
    };
  }, [solver, dur, plotW, plotH, vMax, summary.hasBallB]);

  const cursorX = PAD_L + (state.t / dur) * plotW;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const frac = Math.max(0, Math.min(1, (relX - PAD_L) / plotW));
    onSeek(frac * dur);
  };

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[376px] sm:w-[360px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-tight">实时运动图像</div>
          <div className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
            t = {state.t.toFixed(2)} t₀ {summary.eyRatioLabel}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Primary numeric readouts */}
      <div className="mb-3 grid grid-cols-2 gap-2 tabular-nums">
        <div className="rounded-[18px] bg-white/70 p-3 ring-1 ring-white/85">
          <div className="text-[11px] font-semibold text-rose-700">甲球竖直速度 vy甲</div>
          <div className="mt-1 text-[20px] font-semibold leading-none tracking-tight text-slate-900">
            {state.vyA.toFixed(2)}
            <span className="ml-1 text-[11px] font-medium text-slate-500">g t₀</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            深度 {state.yA.toFixed(2)} g t₀²
          </div>
        </div>

        <div className="rounded-[18px] bg-white/70 p-3 ring-1 ring-white/85">
          <div className="text-[11px] font-semibold text-blue-700">
            {state.hasBallB ? '乙球竖直速度 v乙' : '通过 G₁G₂ 次数'}
          </div>
          <div className="mt-1 text-[20px] font-semibold leading-none tracking-tight text-slate-900">
            {state.hasBallB ? (
              <>
                {state.vyB.toFixed(2)}
                <span className="ml-1 text-[11px] font-medium text-slate-500">g t₀</span>
              </>
            ) : (
              <>
                {state.gCrossingsDone}
                <span className="ml-1 text-[11px] font-medium text-slate-500">次</span>
              </>
            )}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {state.hasBallB
              ? `已碰撞 ${state.collisionsDone} / 5 次`
              : state.phaseLabel}
          </div>
        </div>
      </div>

      {/* vy - t graph (clearly shows elastic velocity exchange sawtooth in q3!) */}
      <div className="mb-3 rounded-[20px] bg-white/65 p-3 ring-1 ring-white/85">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-600">
          <span>竖直速度 vy 与时间 t 关系</span>
          <span className="text-[10.5px] text-slate-400">点击图像跳转时刻</span>
        </div>
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          onClick={handleSvgClick}
          className="h-auto w-full cursor-pointer select-none"
        >
          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const y = PAD_T + plotH * f;
            const val = vMax * (1 - f);
            return (
              <g key={f}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={SVG_W - PAD_R}
                  y2={y}
                  stroke="#cbd5e1"
                  strokeDasharray="2 3"
                  strokeWidth={0.8}
                />
                <text
                  x={PAD_L - 5}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#64748b"
                >
                  {val.toFixed(0)}
                </text>
              </g>
            );
          })}

          {/* Collision vertical guides in q3 */}
          {summary.collisions.map((c) => {
            const x = PAD_L + (c.t / dur) * plotW;
            return (
              <line
                key={c.index}
                x1={x}
                y1={PAD_T}
                x2={x}
                y2={PAD_T + plotH}
                stroke="#f59e0b"
                strokeOpacity={0.35}
                strokeDasharray="3 2"
                strokeWidth={1}
              />
            );
          })}

          {/* Curves */}
          <path d={pathVa} fill="none" stroke="#e11d48" strokeWidth={2} />
          {summary.hasBallB && (
            <path d={pathVb} fill="none" stroke="#2563eb" strokeWidth={2} />
          )}

          {/* Current time cursor */}
          <line
            x1={cursorX}
            y1={PAD_T}
            x2={cursorX}
            y2={PAD_T + plotH}
            stroke="#0f172a"
            strokeWidth={1.2}
          />

          <text
            x={SVG_W - PAD_R}
            y={SVG_H - 4}
            textAnchor="end"
            fontSize="9.5"
            fill="#64748b"
          >
            t / t₀
          </text>
        </svg>
        <div className="mt-1 flex items-center justify-end gap-3 text-[10.5px] font-medium">
          <span className="text-rose-600">红线 甲球 vy甲</span>
          {summary.hasBallB && <span className="text-blue-600">蓝线 乙球 v乙</span>}
        </div>
      </div>

      {/* y - t depth graph */}
      <div className="rounded-[20px] bg-white/65 p-3 ring-1 ring-white/85">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-600">
          <span>下落深度 y 与时间 t（向下为正，H = 40 g t₀²）</span>
        </div>
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          onClick={handleSvgClick}
          className="h-auto w-full cursor-pointer select-none"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const y = PAD_T + plotH * f;
            const val = H_PHYS * f;
            return (
              <g key={f}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={SVG_W - PAD_R}
                  y2={y}
                  stroke="#cbd5e1"
                  strokeDasharray="2 3"
                  strokeWidth={0.8}
                />
                <text
                  x={PAD_L - 5}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#64748b"
                >
                  {val.toFixed(0)}
                </text>
              </g>
            );
          })}

          <path d={pathYa} fill="none" stroke="#e11d48" strokeWidth={2} />
          {summary.hasBallB && (
            <path d={pathYb} fill="none" stroke="#2563eb" strokeWidth={2} />
          )}

          {/* Collision dots */}
          {summary.collisions.map((c) => {
            const x = PAD_L + (c.t / dur) * plotW;
            const y = PAD_T + (c.y / H_PHYS) * plotH;
            return (
              <circle
                key={c.index}
                cx={x}
                cy={y}
                r={3.2}
                fill="#f59e0b"
                stroke="#ffffff"
                strokeWidth={1}
              />
            );
          })}

          <line
            x1={cursorX}
            y1={PAD_T}
            x2={cursorX}
            y2={PAD_T + plotH}
            stroke="#0f172a"
            strokeWidth={1.2}
          />
        </svg>
      </div>
    </div>
  );
};
