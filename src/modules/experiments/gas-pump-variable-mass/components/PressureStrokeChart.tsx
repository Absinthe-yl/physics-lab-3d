import React, { useMemo } from 'react';
import {
  buildStrokeSeries,
  computeDecayRatio,
  computeInflateStepKpa,
} from '../physics';
import { GasPumpTelemetry, MAX_STROKES } from '../types';

interface PressureStrokeChartProps {
  telemetry: GasPumpTelemetry;
}

const SVG_W = 228;
const SVG_H = 128;
const PAD_L = 32;
const PAD_R = 10;
const PAD_T = 12;
const PAD_B = 22;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

export const PressureStrokeChart: React.FC<PressureStrokeChartProps> = ({
  telemetry,
}) => {
  const { mode, strokeCount, vesselVolumeL, pumpVolumeL, p0Kpa, exactPressureKpa } =
    telemetry;
  const isInflate = mode === 'inflate';

  const fullSeries = useMemo(
    () => buildStrokeSeries(mode, MAX_STROKES, vesselVolumeL, pumpVolumeL, p0Kpa),
    [mode, vesselVolumeL, pumpVolumeL, p0Kpa]
  );

  // Dynamic Y domain cleanly tailored to mode so curve fills the plot nicely
  const yMax = useMemo(() => {
    if (!isInflate) {
      return Math.ceil((p0Kpa * 1.15) / 20) * 20;
    }
    const maxP = fullSeries[MAX_STROKES]?.pressureKpa ?? 400;
    return Math.max(200, Math.ceil(maxP / 50) * 50);
  }, [isInflate, p0Kpa, fullSeries]);

  const nToX = (n: number) => PAD_L + (n / MAX_STROKES) * PLOT_W;
  const pToY = (p: number) =>
    PAD_T + PLOT_H - (Math.max(0, Math.min(yMax, p)) / yMax) * PLOT_H;

  // Theoretical dashed guide for all n = 0..10
  const guidePath = useMemo(
    () =>
      fullSeries
        .map(
          (pt, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${nToX(pt.n).toFixed(1)} ${pToY(pt.pressureKpa).toFixed(1)}`
        )
        .join(' '),
    [fullSeries, yMax]
  );

  // Live solid stair/point path from n = 0..strokeCount
  const activePoints = fullSeries.slice(0, strokeCount + 1);
  const activePath = activePoints
    .map(
      (pt, idx) =>
        `${idx === 0 ? 'M' : 'L'} ${nToX(pt.n).toFixed(1)} ${pToY(pt.pressureKpa).toFixed(1)}`
    )
    .join(' ');

  const stepKpa = computeInflateStepKpa(vesselVolumeL, pumpVolumeL, p0Kpa);
  const decayQ = computeDecayRatio(vesselVolumeL, pumpVolumeL);

  const curX = nToX(strokeCount);
  const curY = pToY(exactPressureKpa);
  const p0Y = pToY(p0Kpa);

  const yTicks = [0, yMax * 0.5, yMax];

  return (
    <div className="liquid-glass pointer-events-auto hidden sm:block fixed left-6 top-[72px] z-20 w-[256px] rounded-[22px] p-3.5 text-slate-900">
      {/* Header */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold tracking-tight text-slate-900">
          p - n 压强规律
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isInflate
              ? 'bg-emerald-600/12 text-emerald-700'
              : 'bg-sky-600/12 text-sky-700'
          }`}
        >
          {isInflate ? '等差直线增长' : '等比指数衰减'}
        </span>
      </div>

      {/* Live Numeric Readout Strip */}
      <div className="mb-2 flex items-baseline justify-between border-b border-slate-900/[0.06] pb-1.5">
        <div className="flex items-baseline gap-1">
          <span className="text-[20px] font-bold leading-none tracking-tight text-slate-900 tabular-nums">
            {exactPressureKpa.toFixed(1)}
          </span>
          <span className="text-[11px] font-medium text-slate-500">kPa</span>
        </div>
        <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
          第 {strokeCount} / {MAX_STROKES} 次
        </span>
      </div>

      {/* Compact SVG p - n Plot */}
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="压强随操作次数变化图像"
      >
        {/* Horizontal grid lines & Y-axis ticks */}
        {yTicks.map((val) => {
          const y = pToY(val);
          return (
            <g key={val}>
              <line
                x1={PAD_L}
                y1={y}
                x2={PAD_L + PLOT_W}
                y2={y}
                stroke="rgba(15,23,42,0.08)"
                strokeWidth="1"
              />
              <text
                x={PAD_L - 5}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[9px] tabular-nums"
              >
                {Math.round(val)}
              </text>
            </g>
          );
        })}

        {/* p = p₀ reference line */}
        <line
          x1={PAD_L}
          y1={p0Y}
          x2={PAD_L + PLOT_W}
          y2={p0Y}
          stroke="rgba(100,116,139,0.45)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <text
          x={PAD_L + PLOT_W - 2}
          y={p0Y - 3}
          textAnchor="end"
          className="fill-slate-500 text-[8.5px] font-medium"
        >
          p₀
        </text>

        {/* Axes */}
        <line
          x1={PAD_L}
          y1={PAD_T}
          x2={PAD_L}
          y2={PAD_T + PLOT_H}
          stroke="rgba(15,23,42,0.28)"
          strokeWidth="1.2"
        />
        <line
          x1={PAD_L}
          y1={PAD_T + PLOT_H}
          x2={PAD_L + PLOT_W}
          y2={PAD_T + PLOT_H}
          stroke="rgba(15,23,42,0.28)"
          strokeWidth="1.2"
        />

        {/* X ticks: 0, 5, 10 */}
        {[0, 5, 10].map((tickN) => (
          <text
            key={tickN}
            x={nToX(tickN)}
            y={PAD_T + PLOT_H + 12}
            textAnchor="middle"
            className="fill-slate-400 text-[9px] tabular-nums"
          >
            {tickN}
          </text>
        ))}
        <text
          x={PAD_L + PLOT_W}
          y={PAD_T + PLOT_H + 19}
          textAnchor="end"
          className="fill-slate-500 text-[8.5px] font-medium"
        >
          次数 n
        </text>
        <text
          x={PAD_L + 3}
          y={PAD_T - 2}
          textAnchor="start"
          className="fill-slate-500 text-[8.5px] font-medium"
        >
          p (kPa)
        </text>

        {/* Full theoretical dashed curve */}
        <path
          d={guidePath}
          fill="none"
          stroke={isInflate ? 'rgba(5,150,105,0.3)' : 'rgba(2,132,199,0.32)'}
          strokeWidth="1.6"
          strokeDasharray="4 3"
        />

        {/* Live solid curve up to current n */}
        {activePoints.length > 1 && (
          <path
            d={activePath}
            fill="none"
            stroke={isInflate ? '#059669' : '#0284c7'}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Discrete completed stroke nodes */}
        {activePoints.map((pt) => (
          <circle
            key={pt.n}
            cx={nToX(pt.n)}
            cy={pToY(pt.pressureKpa)}
            r={pt.n === strokeCount ? 3.8 : 2.3}
            fill={isInflate ? '#059669' : '#0284c7'}
            stroke="#ffffff"
            strokeWidth={pt.n === strokeCount ? 1.5 : 1}
          />
        ))}

        {/* Active point vertical drop-line */}
        {strokeCount > 0 && (
          <line
            x1={curX}
            y1={curY + 4}
            x2={curX}
            y2={PAD_T + PLOT_H}
            stroke={isInflate ? 'rgba(5,150,105,0.28)' : 'rgba(2,132,199,0.28)'}
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}
      </svg>

      {/* Concise Law Summary Footer */}
      <div className="mt-1.5 flex items-center justify-between rounded-xl bg-white/60 px-2.5 py-1.5 text-[10.5px] ring-1 ring-white/80">
        <span className="font-medium text-slate-700">
          {isInflate ? 'pₙ = p₀(1 + nΔV/V)' : 'pₙ = p₀[V/(V+ΔV)]ⁿ'}
        </span>
        <span
          className={`font-semibold tabular-nums ${
            isInflate ? 'text-emerald-700' : 'text-sky-700'
          }`}
        >
          {isInflate ? `每次 +${stepKpa.toFixed(1)}` : `公比 ${decayQ.toFixed(3)}`}
        </span>
      </div>
    </div>
  );
};
