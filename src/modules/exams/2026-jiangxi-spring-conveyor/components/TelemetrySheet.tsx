import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { ExamPhysicsSolver } from '../solver';
import { SimulationState } from '../types';

interface TelemetrySheetProps {
  solver: ExamPhysicsSolver;
  state: SimulationState;
  onSeek: (t: number) => void;
  onClose: () => void;
}

export const TelemetrySheet: React.FC<TelemetrySheetProps> = ({
  solver,
  state,
  onSeek,
  onClose,
}) => {
  const { summary } = solver;
  const dur = summary.totalDuration;

  const samples = useMemo(() => solver.sampleCurve(180), [solver]);

  // SVG chart bounds
  const svgW = 280;
  const svgH = 152;
  const padL = 30;
  const padR = 10;
  const padT = 14;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const vMax = Math.max(2.6, Math.ceil(Math.max(summary.va, summary.v0, summary.vb) + 0.4));
  const vMin = -vMax;

  const toX = (t: number) => padL + (t / dur) * plotW;
  const toY = (v: number) => padT + ((vMax - v) / (vMax - vMin)) * plotH;

  const pathA = useMemo(
    () =>
      samples
        .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.avx).toFixed(1)}`)
        .join(' '),
    [samples, dur, vMax]
  );

  const pathB = useMemo(
    () =>
      samples
        .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.bvx).toFixed(1)}`)
        .join(' '),
    [samples, dur, vMax]
  );

  const cursorX = toX(state.t);
  const zeroY = toY(0);

  const handleChartClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * svgW;
    const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
    onSeek(ratio * dur);
  };

  const bSpeed = Math.hypot(state.bvx, state.bvy);
  const displayAvx = Math.abs(state.avx) < 0.005 ? 0 : state.avx;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[356px] sm:w-[344px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">实时遥测与 v-t 图像</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Symmetrical live readout card */}
      <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 tabular-nums">
        <div className="flex flex-col items-start pr-3">
          <div className="text-[11px] font-semibold text-rose-700">物块 a 水平速度</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {displayAvx < 0 ? '-' : ''}
              {Math.abs(displayAvx).toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">m/s</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            xₐ {(state.ax * 100).toFixed(1)} cm
          </div>
          <div className="mt-0.5 text-[11px] text-rose-700/85">{state.aPhaseLabel}</div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px -translate-x-1/2 bg-slate-900/[0.08]" />

        <div className="flex flex-col items-end pl-3 text-right">
          <div className="text-[11px] font-semibold text-blue-700">物块 b 合速度</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {bSpeed.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">m/s</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            d {state.bDistFromEdge.toFixed(2)} m
          </div>
          <div className="mt-0.5 text-[11px] text-blue-700/85">{state.bPhaseLabel}</div>
        </div>
      </div>

      {/* Interactive horizontal velocity v_x - t graph */}
      <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>水平速度 vₓ - t（向右为正）</span>
          <div className="flex items-center gap-2.5 font-medium">
            <span className="text-rose-700">a</span>
            <span className="text-blue-700">b</span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          onClick={handleChartClick}
          className="w-full cursor-pointer overflow-visible select-none"
        >
          {/* Horizontal grid lines */}
          {[-2, -1, 0, 1, 2].map((v) => {
            if (Math.abs(v) > vMax) return null;
            const y = toY(v);
            const isZero = v === 0;
            return (
              <g key={v}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke={isZero ? 'rgba(15,23,42,0.28)' : 'rgba(15,23,42,0.06)'}
                  strokeWidth={isZero ? 1.2 : 1}
                />
                <text
                  x={padL - 5}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#64748b"
                >
                  {v}
                </text>
              </g>
            );
          })}

          {/* Belt velocity dashed reference v0 */}
          <line
            x1={padL}
            y1={toY(summary.v0)}
            x2={padL + plotW}
            y2={toY(summary.v0)}
            stroke="#94a3b8"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Y axis */}
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />

          {/* X ticks */}
          <text x={padL} y={padT + plotH + 14} fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#64748b">
            {dur.toFixed(2)} s
          </text>

          {/* Curves */}
          <path d={pathA} fill="none" stroke="#be123c" strokeWidth="1.8" strokeLinejoin="round" />
          <path d={pathB} fill="none" stroke="#2563eb" strokeWidth="1.8" strokeLinejoin="round" />

          {/* Live time cursor */}
          <line
            x1={cursorX}
            y1={padT}
            x2={cursorX}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth="1.1"
            strokeDasharray="2.5 2.5"
            opacity="0.55"
          />
          <circle cx={cursorX} cy={zeroY} r={2} fill="#0f172a" opacity="0.35" />

          {/* Live state points */}
          <circle
            cx={cursorX}
            cy={toY(state.avx)}
            r={3.8}
            fill="#be123c"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
          <circle
            cx={cursorX}
            cy={toY(state.bvx)}
            r={3.8}
            fill="#2563eb"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Compact key physical invariants */}
      <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] tabular-nums">
        <div className="rounded-2xl bg-white/58 px-2 py-2 ring-1 ring-white/75">
          <div className="text-slate-500">传送带 v₀</div>
          <div className="mt-0.5 font-semibold text-slate-900">{summary.v0.toFixed(2)} m/s</div>
        </div>
        <div className="rounded-2xl bg-white/58 px-2 py-2 ring-1 ring-white/75">
          <div className="text-slate-500">首落点 d₁</div>
          <div className="mt-0.5 font-semibold text-slate-900">{summary.d1.toFixed(2)} m</div>
        </div>
        <div className="rounded-2xl bg-white/58 px-2 py-2 ring-1 ring-white/75">
          <div className="text-slate-500">终停距 d₀</div>
          <div className="mt-0.5 font-semibold text-blue-700">{summary.d0.toFixed(2)} m</div>
        </div>
      </div>
    </div>
  );
};
