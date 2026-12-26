import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { KeplerFieldSolver } from '../solver';
import { KeplerSimState } from '../types';

interface TelemetrySheetProps {
  solver: KeplerFieldSolver;
  state: KeplerSimState;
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
  const isCombined = summary.mode === 'combined';

  const samples = useMemo(() => {
    const arr: KeplerSimState[] = [];
    const n = 150;
    for (let i = 0; i <= n; i++) {
      arr.push(solver.sample((i / n) * dur));
    }
    return arr;
  }, [solver, dur]);

  const svgW = 280;
  const svgH = 148;
  const padL = 30;
  const padR = 10;
  const padT = 14;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const yMax = 6.6;
  const yMin = 0;
  const toX = (t: number) => padL + (t / dur) * plotW;
  const toY = (val: number) => padT + ((yMax - val) / (yMax - yMin)) * plotH;

  const pathSpeed = useMemo(
    () =>
      samples
        .map(
          (s, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.speed).toFixed(1)}`
        )
        .join(' '),
    [samples, dur]
  );

  const pathRadius = useMemo(
    () =>
      samples
        .map(
          (s, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.r).toFixed(1)}`
        )
        .join(' '),
    [samples, dur]
  );

  const cursorX = toX(state.t);
  const tArcX = toX(summary.tArc);

  const handleChartClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * svgW;
    const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
    onSeek(ratio * dur);
  };

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[356px] sm:w-[344px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">实时轨道与受力数据</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Primary readout: speed v & distance r */}
      <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 tabular-nums">
        <div className="flex flex-col items-start pr-3">
          <div className="text-[11px] font-semibold text-blue-700">粒子速率 v</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {state.speed.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">v₀</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            {isCombined ? '近点 6.00 远点 2.00' : '全程恒定 2.00'}
          </div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px -translate-x-1/2 bg-slate-900/[0.08]" />

        <div className="flex flex-col items-end pl-3 text-right">
          <div className="text-[11px] font-semibold text-indigo-700">距 O₁ 距离 r</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {state.r.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">y₀</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            {isCombined ? '近点 2.00 远点 6.00' : '圆弧半径 2.00'}
          </div>
        </div>
      </div>

      {/* Interactive v(t) & r(t) SVG curve */}
      <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>速率 v 与矢径 r 随时间变化</span>
          <div className="flex items-center gap-2.5 font-medium">
            <span className="text-blue-700">v</span>
            <span className="text-indigo-700">r</span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          onClick={handleChartClick}
          className="w-full cursor-pointer overflow-visible select-none"
        >
          {/* Horizontal reference ticks at 2, 4, 6 */}
          {[2, 4, 6].map((val) => {
            const y = toY(val);
            return (
              <g key={val}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke="rgba(15,23,42,0.1)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9" fill="#64748b">
                  {val}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />
          <line
            x1={padL}
            y1={padT + plotH}
            x2={padL + plotW}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />

          {/* Boundary line at N (x = 0 exit) */}
          <line
            x1={tArcX}
            y1={padT}
            x2={tArcX}
            y2={padT + plotH}
            stroke="#0284c7"
            strokeWidth="1.1"
            strokeDasharray="3 2.5"
            opacity="0.7"
          />
          <text x={tArcX + 3} y={padT + 9} fontSize="8.5" fill="#0369a1">
            N点
          </text>

          <path d={pathRadius} fill="none" stroke="#4f46e5" strokeWidth="1.8" strokeLinejoin="round" />
          <path d={pathSpeed} fill="none" stroke="#2563eb" strokeWidth="1.8" strokeLinejoin="round" />

          {/* Time cursor */}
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
          <circle
            cx={cursorX}
            cy={toY(state.r)}
            r={3.6}
            fill="#4f46e5"
            stroke="#ffffff"
            strokeWidth="1.4"
          />
          <circle
            cx={cursorX}
            cy={toY(state.speed)}
            r={3.6}
            fill="#2563eb"
            stroke="#ffffff"
            strokeWidth="1.4"
          />
        </svg>
      </div>

      {/* Live force & phase strip */}
      <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] tabular-nums">
        <div className="rounded-2xl bg-white/58 px-2 py-2 ring-1 ring-white/75">
          <div className="text-slate-500">洛伦兹力 FB</div>
          <div className="mt-0.5 font-semibold text-amber-700">
            {state.fB.toFixed(2)} F₀
          </div>
        </div>
        <div className="rounded-2xl bg-white/58 px-2 py-2 ring-1 ring-white/75">
          <div className="text-slate-500">库仑力 FE</div>
          <div className="mt-0.5 font-semibold text-rose-700">
            {state.fE.toFixed(2)} F₀
          </div>
        </div>
        <div className="rounded-2xl bg-white/58 px-2 py-2 ring-1 ring-white/75">
          <div className="text-slate-500">当前阶段</div>
          <div className="mt-0.5 truncate font-semibold text-slate-900">
            {state.phase === 'arc'
              ? '磁场圆弧'
              : state.phase === 'ellipse'
                ? '椭圆轨道'
                : '匀速直线'}
          </div>
        </div>
      </div>
    </div>
  );
};
