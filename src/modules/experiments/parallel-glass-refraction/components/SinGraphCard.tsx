import React from 'react';
import { ParallelGlassTelemetry } from '../types';

interface SinGraphCardProps {
  telemetry: ParallelGlassTelemetry;
}

const SVG_W = 220;
const SVG_H = 148;
const PAD_L = 34;
const PAD_R = 14;
const PAD_T = 14;
const PAD_B = 26;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

const toX = (sinR: number) => PAD_L + Math.min(1, Math.max(0, sinR)) * PLOT_W;
const toY = (sinI: number) =>
  PAD_T + (1 - Math.min(1, Math.max(0, sinI))) * PLOT_H;

export const SinGraphCard: React.FC<SinGraphCardProps> = ({ telemetry }) => {
  const {
    mode,
    refractiveIndex,
    sinI,
    sinR,
    lateralShiftCm,
    boundaryShiftError,
    measuredSinR,
    measuredN,
    incidentAngleDeg,
  } = telemetry;

  const showError =
    mode === 'pins' && boundaryShiftError && incidentAngleDeg >= 0.5;

  // True line sin i = n sin r from (0, 0) to (1 / n, 1)
  const endSinR = Math.min(1, 1 / refractiveIndex);
  const endSinI = Math.min(1, refractiveIndex * endSinR);

  // Erroneous measured line when bb' is drawn shifted outward (n测 < n真)
  const errEndSinR = showError ? Math.min(1, 1 / Math.max(measuredN, 1.01)) : 0;
  const errEndSinI = showError ? Math.min(1, measuredN * errEndSinR) : 0;

  const curX = toX(sinR);
  const curY = toY(sinI);
  const errX = toX(measuredSinR);

  return (
    <div className="liquid-glass hidden sm:block fixed left-6 top-[72px] z-20 w-[252px] rounded-2xl px-3.5 py-3 text-slate-900">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[12px] font-semibold text-slate-800">
          sin i - sin r 图像
        </span>
        <span className="text-[11px] font-medium text-sky-700 tabular-nums">
          斜率 k = n
        </span>
      </div>

      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="w-full h-auto overflow-visible"
        aria-label="正弦比值线性图像"
      >
        {/* Subtle reference grid */}
        {[0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line
              x1={PAD_L}
              y1={toY(v)}
              x2={PAD_L + PLOT_W}
              y2={toY(v)}
              stroke="rgba(15, 23, 42, 0.08)"
              strokeWidth={1}
            />
            <line
              x1={toX(v)}
              y1={PAD_T}
              x2={toX(v)}
              y2={PAD_T + PLOT_H}
              stroke="rgba(15, 23, 42, 0.08)"
              strokeWidth={1}
            />
          </g>
        ))}

        {/* Axes */}
        <line
          x1={PAD_L}
          y1={PAD_T + PLOT_H}
          x2={PAD_L + PLOT_W + 4}
          y2={PAD_T + PLOT_H}
          stroke="#475569"
          strokeWidth={1.3}
        />
        <line
          x1={PAD_L}
          y1={PAD_T + PLOT_H}
          x2={PAD_L}
          y2={PAD_T - 4}
          stroke="#475569"
          strokeWidth={1.3}
        />

        {/* Axis tick labels */}
        <text
          x={PAD_L - 5}
          y={toY(0.5) + 3}
          textAnchor="end"
          className="fill-slate-500 text-[9px] tabular-nums"
        >
          0.5
        </text>
        <text
          x={PAD_L - 5}
          y={toY(1) + 3}
          textAnchor="end"
          className="fill-slate-500 text-[9px] tabular-nums"
        >
          1.0
        </text>
        <text
          x={toX(0.5)}
          y={PAD_T + PLOT_H + 12}
          textAnchor="middle"
          className="fill-slate-500 text-[9px] tabular-nums"
        >
          0.5
        </text>
        <text
          x={toX(1)}
          y={PAD_T + PLOT_H + 12}
          textAnchor="middle"
          className="fill-slate-500 text-[9px] tabular-nums"
        >
          1.0
        </text>

        {/* Axis names */}
        <text
          x={PAD_L + 4}
          y={PAD_T - 4}
          className="fill-rose-600 text-[9.5px] font-semibold"
        >
          sin i
        </text>
        <text
          x={PAD_L + PLOT_W}
          y={PAD_T + PLOT_H + 22}
          textAnchor="end"
          className="fill-sky-700 text-[9.5px] font-semibold"
        >
          sin r
        </text>

        {/* True straight line: sin i = n sin r */}
        <line
          x1={toX(0)}
          y1={toY(0)}
          x2={toX(endSinR)}
          y2={toY(endSinI)}
          stroke="#0284c7"
          strokeWidth={2}
          strokeLinecap="round"
        />

        {/* Erroneous lower-slope line when bb' shifted outward */}
        {showError && (
          <>
            <line
              x1={toX(0)}
              y1={toY(0)}
              x2={toX(errEndSinR)}
              y2={toY(errEndSinI)}
              stroke="#ea580c"
              strokeWidth={1.6}
              strokeDasharray="4 3"
            />
            <circle
              cx={errX}
              cy={curY}
              r={3.8}
              fill="#ea580c"
              stroke="#ffffff"
              strokeWidth={1.4}
            />
          </>
        )}

        {/* Dashed projections to axes for live point */}
        <line
          x1={PAD_L}
          y1={curY}
          x2={curX}
          y2={curY}
          stroke="rgba(225, 29, 72, 0.38)"
          strokeWidth={1}
          strokeDasharray="3 2.5"
        />
        <line
          x1={curX}
          y1={curY}
          x2={curX}
          y2={PAD_T + PLOT_H}
          stroke="rgba(2, 132, 199, 0.38)"
          strokeWidth={1}
          strokeDasharray="3 2.5"
        />

        {/* Live operating point (sin r, sin i) */}
        <circle
          cx={curX}
          cy={curY}
          r={4.2}
          fill="#e11d48"
          stroke="#ffffff"
          strokeWidth={1.6}
        />
      </svg>

      {/* Bottom compact metrics: measured n and lateral shift Δx */}
      <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-900/8 pt-2">
        <div>
          <div className="text-[10.5px] text-slate-500">
            {showError ? '测得 n测 (偏小)' : '测得折射率 n'}
          </div>
          <div
            className={`text-[15px] font-bold tabular-nums leading-tight ${
              showError ? 'text-orange-600' : 'text-sky-700'
            }`}
          >
            {(showError ? measuredN : refractiveIndex).toFixed(2)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10.5px] text-slate-500">侧移量 Δx</div>
          <div className="text-[15px] font-bold text-emerald-700 tabular-nums leading-tight">
            {lateralShiftCm.toFixed(2)} cm
          </div>
        </div>
      </div>
    </div>
  );
};
