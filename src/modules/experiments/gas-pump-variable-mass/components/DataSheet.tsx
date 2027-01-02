import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import {
  buildStrokeSeries,
  computeDecayRatio,
  computeInflateStepKpa,
} from '../physics';
import { GasPumpTelemetry, MAX_STROKES } from '../types';

interface DataSheetProps {
  telemetry: GasPumpTelemetry;
  onClose: () => void;
}

const SVG_W = 290;
const SVG_H = 166;
const PAD_L = 38;
const PAD_R = 14;
const PAD_T = 14;
const PAD_B = 26;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

export const DataSheet: React.FC<DataSheetProps> = ({ telemetry, onClose }) => {
  const {
    mode,
    strokeCount,
    exactPressureKpa,
    massRatio,
    vesselVolumeL,
    pumpVolumeL,
    p0Kpa,
    history,
  } = telemetry;

  const isInflate = mode === 'inflate';
  const stepKpa = computeInflateStepKpa(vesselVolumeL, pumpVolumeL, p0Kpa);
  const decayQ = computeDecayRatio(vesselVolumeL, pumpVolumeL);

  const inflateSeries = useMemo(
    () => buildStrokeSeries('inflate', MAX_STROKES, vesselVolumeL, pumpVolumeL, p0Kpa),
    [vesselVolumeL, pumpVolumeL, p0Kpa]
  );
  const evacuateSeries = useMemo(
    () => buildStrokeSeries('evacuate', MAX_STROKES, vesselVolumeL, pumpVolumeL, p0Kpa),
    [vesselVolumeL, pumpVolumeL, p0Kpa]
  );

  const activeSeries = isInflate ? inflateSeries : evacuateSeries;
  const yMax = useMemo(() => {
    const topP = isInflate
      ? inflateSeries[MAX_STROKES]?.pressureKpa ?? 400
      : p0Kpa * 1.25;
    return Math.max(150, Math.ceil(topP / 50) * 50);
  }, [isInflate, inflateSeries, p0Kpa]);

  const nToX = (n: number) => PAD_L + (n / MAX_STROKES) * PLOT_W;
  const pToY = (p: number) =>
    PAD_T + PLOT_H - (Math.max(0, Math.min(yMax, p)) / yMax) * PLOT_H;

  const fullGuidePath = activeSeries
    .map(
      (pt, idx) =>
        `${idx === 0 ? 'M' : 'L'} ${nToX(pt.n).toFixed(1)} ${pToY(pt.pressureKpa).toFixed(1)}`
    )
    .join(' ');

  const livePath = activeSeries
    .slice(0, strokeCount + 1)
    .map(
      (pt, idx) =>
        `${idx === 0 ? 'M' : 'L'} ${nToX(pt.n).toFixed(1)} ${pToY(pt.pressureKpa).toFixed(1)}`
    )
    .join(' ');

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[368px] sm:w-[356px] max-h-[calc(100dvh-116px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">实时数据与推导</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Primary Hero Readout */}
      <div className="mb-3.5 rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/90">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              当前容器气压 pₙ（n = {strokeCount}）
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-[28px] font-bold leading-none tracking-tight text-slate-900 tabular-nums">
                {exactPressureKpa.toFixed(1)}
              </span>
              <span className="text-[12.5px] font-semibold text-slate-500">kPa</span>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium text-slate-500">相对质量 mₙ / m₀</div>
            <div
              className={`mt-0.5 text-[18px] font-bold tabular-nums ${
                isInflate ? 'text-emerald-700' : 'text-sky-700'
              }`}
            >
              {massRatio.toFixed(3)}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.06] pt-2 text-[11.5px] text-slate-600 tabular-nums">
          <span>V = {vesselVolumeL.toFixed(1)} L</span>
          <span>ΔV = {pumpVolumeL.toFixed(1)} L</span>
          <span>p₀ = {p0Kpa} kPa</span>
        </div>
      </div>

      {/* Detailed p - n SVG Graph */}
      <div className="mb-3.5 rounded-[20px] bg-white/65 p-3 ring-1 ring-white/85">
        <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
          <span className="font-semibold text-slate-800">p - n 图像</span>
          <span
            className={`font-semibold ${
              isInflate ? 'text-emerald-700' : 'text-sky-700'
            }`}
          >
            {isInflate
              ? `等差递增 Δp = +${stepKpa.toFixed(1)} kPa`
              : `等比衰减 q = ${decayQ.toFixed(3)} 永不归零`}
          </span>
        </div>

        <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} className="w-full overflow-visible">
          {[0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax].map((val) => {
            const y = pToY(val);
            return (
              <g key={val}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={PAD_L + PLOT_W}
                  y2={y}
                  stroke="rgba(15,23,42,0.07)"
                  strokeWidth="1"
                />
                <text
                  x={PAD_L - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[9.5px] tabular-nums"
                >
                  {Math.round(val)}
                </text>
              </g>
            );
          })}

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

          {[0, 2, 4, 6, 8, 10].map((tickN) => (
            <text
              key={tickN}
              x={nToX(tickN)}
              y={PAD_T + PLOT_H + 14}
              textAnchor="middle"
              className="fill-slate-500 text-[9.5px] tabular-nums"
            >
              {tickN}
            </text>
          ))}

          <path
            d={fullGuidePath}
            fill="none"
            stroke={isInflate ? 'rgba(5,150,105,0.28)' : 'rgba(2,132,199,0.28)'}
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />

          {strokeCount > 0 && (
            <path
              d={livePath}
              fill="none"
              stroke={isInflate ? '#059669' : '#0284c7'}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {activeSeries.slice(0, strokeCount + 1).map((pt) => (
            <circle
              key={pt.n}
              cx={nToX(pt.n)}
              cy={pToY(pt.pressureKpa)}
              r={pt.n === strokeCount ? 4.2 : 2.6}
              fill={isInflate ? '#059669' : '#0284c7'}
              stroke="#ffffff"
              strokeWidth="1.4"
            />
          ))}
        </svg>
      </div>

      {/* Exact Formula Derivation Block */}
      <div className="mb-3.5 rounded-[18px] bg-slate-900/[0.04] p-3 text-[12px] leading-relaxed text-slate-700">
        <div className="mb-1 text-[11.5px] font-semibold text-slate-900">
          {isInflate ? '打气等温变质量方程' : '抽气等温变质量方程'}
        </div>
        {isInflate ? (
          <div className="space-y-1 font-medium text-blue-950/90 tabular-nums">
            <div>p₀V + np₀ΔV = pₙV</div>
            <div>pₙ = p₀(1 + nΔV / V)</div>
            <div className="text-[11px] font-normal text-slate-600">
              每次压入等量气体，压强增量 Δp = p₀ΔV / V = +{stepKpa.toFixed(1)} kPa 恒定
            </div>
          </div>
        ) : (
          <div className="space-y-1 font-medium text-blue-950/90 tabular-nums">
            <div>第 1 次：p₀V = p₁(V + ΔV)</div>
            <div>第 n 次：pₙ = p₀[V / (V + ΔV)]ⁿ</div>
            <div className="text-[11px] font-normal text-slate-600">
              每次抽出气体质量递减，压强按公比 q = {decayQ.toFixed(3)} 衰减，有限次抽气无法达到绝对真空
            </div>
          </div>
        )}
      </div>

      {/* Stroke-by-Stroke Record Table */}
      <div className="rounded-[18px] bg-white/62 p-3 ring-1 ring-white/85">
        <div className="mb-2 text-[11.5px] font-semibold text-slate-700">
          逐次记录（等温 T 恒定）
        </div>
        <div className="grid grid-cols-4 border-b border-slate-900/[0.08] pb-1 text-[10.5px] font-semibold text-slate-500">
          <span>次数 n</span>
          <span className="text-right">pₙ (kPa)</span>
          <span className="text-right">Δp (kPa)</span>
          <span className="text-right">mₙ / m₀</span>
        </div>
        <div className="mt-1 space-y-1 text-[11.5px] tabular-nums">
          {history.map((row) => (
            <div
              key={row.n}
              className={`grid grid-cols-4 rounded-lg px-1 py-0.5 ${
                row.n === strokeCount ? 'bg-slate-900/[0.06] font-semibold text-slate-900' : 'text-slate-600'
              }`}
            >
              <span>{row.n}</span>
              <span className="text-right">{row.pressureKpa.toFixed(1)}</span>
              <span
                className={`text-right ${
                  row.n === 0
                    ? 'text-slate-400'
                    : isInflate
                      ? 'text-emerald-700'
                      : 'text-sky-700'
                }`}
              >
                {row.n === 0
                  ? '—'
                  : `${row.deltaPressureKpa >= 0 ? '+' : ''}${row.deltaPressureKpa.toFixed(1)}`}
              </span>
              <span className="text-right">{row.massRatio.toFixed(3)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
