import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import {
  computeEp,
  computeFAttractive,
  computeFNet,
  computeFRepulsive,
} from '../physics';
import {
  MolecularTelemetry,
  R_EQ,
  R_MAX,
  R_PEAK_ATTRACTION,
} from '../types';

interface DataSheetProps {
  telemetry: MolecularTelemetry;
  onJumpSeparation: (rRatio: number) => void;
  onClose: () => void;
}

const SVG_W = 286;
const PAD_L = 34;
const PAD_R = 12;
const PLOT_W = SVG_W - PAD_L - PAD_R;

const R_PLOT_MIN = 0.8;
const R_PLOT_MAX = R_MAX;

const F_PLOT_H = 122;
const F_PAD_T = 10;
const F_PAD_B = 18;
const F_SVG_H = F_PLOT_H + F_PAD_T + F_PAD_B;
const F_MIN = -14;
const F_MAX = 20;

const EP_PLOT_H = 112;
const EP_PAD_T = 10;
const EP_PAD_B = 20;
const EP_SVG_H = EP_PLOT_H + EP_PAD_T + EP_PAD_B;
const EP_MIN = -1.25;
const EP_MAX = 2.6;

function rToX(r: number): number {
  const clamped = Math.max(R_PLOT_MIN, Math.min(R_PLOT_MAX, r));
  return PAD_L + ((clamped - R_PLOT_MIN) / (R_PLOT_MAX - R_PLOT_MIN)) * PLOT_W;
}

function fToY(f: number): number {
  const clamped = Math.max(F_MIN, Math.min(F_MAX, f));
  return F_PAD_T + F_PLOT_H - ((clamped - F_MIN) / (F_MAX - F_MIN)) * F_PLOT_H;
}

function epToY(ep: number): number {
  const clamped = Math.max(EP_MIN, Math.min(EP_MAX, ep));
  return EP_PAD_T + EP_PLOT_H - ((clamped - EP_MIN) / (EP_MAX - EP_MIN)) * EP_PLOT_H;
}

function buildCurvePath(
  samples: number,
  evalY: (r: number) => number,
  minVal: number,
  maxVal: number,
  mapY: (v: number) => number
): string {
  const parts: string[] = [];
  let penDown = false;
  for (let i = 0; i <= samples; i++) {
    const r = R_PLOT_MIN + (i / samples) * (R_PLOT_MAX - R_PLOT_MIN);
    const val = evalY(r);
    if (val < minVal || val > maxVal) {
      penDown = false;
      continue;
    }
    const x = rToX(r).toFixed(1);
    const y = mapY(val).toFixed(1);
    parts.push(`${penDown ? 'L' : 'M'} ${x} ${y}`);
    penDown = true;
  }
  return parts.join(' ');
}

function formatSigned(val: number, digits = 2): string {
  if (Math.abs(val) < 0.005) return '0.00';
  return `${val > 0 ? '+' : ''}${val.toFixed(digits)}`;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  telemetry,
  onJumpSeparation,
  onClose,
}) => {
  const curves = useMemo(() => {
    return {
      fRep: buildCurvePath(140, computeFRepulsive, F_MIN, F_MAX, fToY),
      fAtt: buildCurvePath(140, (r) => -computeFAttractive(r), F_MIN, F_MAX, fToY),
      fNet: buildCurvePath(140, computeFNet, F_MIN, F_MAX, fToY),
      ep: buildCurvePath(140, computeEp, EP_MIN, EP_MAX, epToY),
    };
  }, []);

  const liveX = rToX(telemetry.rRatio);
  const eqX = rToX(R_EQ);
  const fZeroY = fToY(0);
  const epZeroY = epToY(0);

  const liveFNetY = fToY(telemetry.fNet);
  const liveEpY = epToY(telemetry.ep);
  const showFNetDot = telemetry.fNet >= F_MIN && telemetry.fNet <= F_MAX;
  const showEpDot = telemetry.ep >= EP_MIN && telemetry.ep <= EP_MAX;

  const regimeLabel =
    telemetry.regime === 'repulsive'
      ? '斥力主导'
      : telemetry.regime === 'equilibrium'
        ? '平衡位置'
        : '引力主导';

  const regimeClass =
    telemetry.regime === 'repulsive'
      ? 'text-rose-700'
      : telemetry.regime === 'equilibrium'
        ? 'text-emerald-700'
        : 'text-blue-700';

  const netColor =
    telemetry.regime === 'repulsive'
      ? '#d97706'
      : telemetry.regime === 'equilibrium'
        ? '#059669'
        : '#059669';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[366px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">数据与图像</span>
          <span className={`ml-2 text-[11.5px] font-semibold ${regimeClass}`}>
            {regimeLabel}
          </span>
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

      {/* Primary Live Readouts */}
      <div className="mb-3 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="grid grid-cols-3 divide-x divide-slate-900/[0.08]">
          <div className="pr-2">
            <div className="text-[10.5px] font-semibold text-slate-500">分子间距 r</div>
            <div className="mt-1 flex items-baseline gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.rRatio.toFixed(2)}
              </span>
              <span className="text-[11px] font-medium text-slate-500">r₀</span>
            </div>
          </div>

          <div className="px-2.5">
            <div className="text-[10.5px] font-semibold text-emerald-700">分子力 F合</div>
            <div className="mt-1 flex items-baseline gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {formatSigned(telemetry.fNet, 2)}
              </span>
            </div>
          </div>

          <div className="pl-2.5 text-right">
            <div className="text-[10.5px] font-semibold text-indigo-700">分子势能 Eₚ</div>
            <div className="mt-1 flex items-baseline justify-end gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {formatSigned(telemetry.ep, 2)}
              </span>
              <span className="text-[11px] font-medium text-slate-500">ε</span>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.06] pt-2 text-[11px] font-medium text-slate-500">
          <span className="text-rose-700">F斥 {telemetry.fRepulsive.toFixed(2)}</span>
          <span className="text-blue-700">F引 {telemetry.fAttractive.toFixed(2)}</span>
          {telemetry.isOscillating ? (
            <span className="text-slate-700">E总 {formatSigned(telemetry.eTotal, 2)} ε</span>
          ) : (
            <span className="text-slate-500">Eₚ 极小值 −1.00 ε</span>
          )}
        </div>
      </div>

      {/* Synchronized Dual Stacked SVG Curves: F-r and Ep-r */}
      <div className="mb-3 space-y-2 rounded-[20px] bg-white/56 p-3 ring-1 ring-white/80">
        {/* Top Plot: F - r */}
        <div>
          <div className="mb-0.5 flex items-center justify-between text-[10.5px] text-slate-500">
            <span className="font-semibold text-slate-700">F - r 分子力曲线</span>
            <span className="space-x-2">
              <span className="text-rose-600">虚线 F斥</span>
              <span className="text-blue-600">虚线 F引</span>
              <span className="font-semibold text-emerald-700">实线 F合</span>
            </span>
          </div>

          <svg viewBox={`0 0 ${SVG_W} ${F_SVG_H}`} className="w-full overflow-visible">
            {/* Axis & zero line */}
            <line
              x1={PAD_L}
              y1={fZeroY}
              x2={PAD_L + PLOT_W}
              y2={fZeroY}
              stroke="rgba(15,23,42,0.32)"
              strokeWidth="1.1"
            />
            <line
              x1={PAD_L}
              y1={F_PAD_T}
              x2={PAD_L}
              y2={F_PAD_T + F_PLOT_H}
              stroke="rgba(15,23,42,0.28)"
              strokeWidth="1.1"
            />

            {/* r = r0 vertical reference */}
            <line
              x1={eqX}
              y1={F_PAD_T}
              x2={eqX}
              y2={F_PAD_T + F_PLOT_H}
              stroke="#059669"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.45"
            />

            {/* Y labels */}
            <text x={PAD_L - 4} y={F_PAD_T + 7} textAnchor="end" fontSize="8.5" fill="#e11d48">
              斥力
            </text>
            <text x={PAD_L - 4} y={fZeroY + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
              0
            </text>
            <text
              x={PAD_L - 4}
              y={F_PAD_T + F_PLOT_H - 2}
              textAnchor="end"
              fontSize="8.5"
              fill="#2563eb"
            >
              引力
            </text>

            {/* Dashed F斥 and -F引 */}
            <path
              d={curves.fRep}
              fill="none"
              stroke="#e11d48"
              strokeWidth="1.35"
              strokeDasharray="4 3"
              opacity="0.72"
            />
            <path
              d={curves.fAtt}
              fill="none"
              stroke="#2563eb"
              strokeWidth="1.35"
              strokeDasharray="4 3"
              opacity="0.72"
            />

            {/* Solid Net Force F合 */}
            <path
              d={curves.fNet}
              fill="none"
              stroke="#059669"
              strokeWidth="2.1"
              strokeLinecap="round"
            />

            {/* Synchronized live vertical cursor */}
            <line
              x1={liveX}
              y1={F_PAD_T}
              x2={liveX}
              y2={F_PAD_T + F_PLOT_H}
              stroke="#0f172a"
              strokeWidth="1.15"
              strokeDasharray="2.5 2.5"
              opacity="0.5"
            />

            {showFNetDot && (
              <>
                <circle cx={liveX} cy={liveFNetY} r={6.5} fill={netColor} opacity="0.22" />
                <circle
                  cx={liveX}
                  cy={liveFNetY}
                  r={3.6}
                  fill={netColor}
                  stroke="#ffffff"
                  strokeWidth="1.4"
                />
              </>
            )}

            {/* r0 marker label */}
            <text
              x={eqX}
              y={F_PAD_T + F_PLOT_H + 12}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="600"
              fill="#047857"
            >
              r₀
            </text>
          </svg>
        </div>

        <div className="h-px bg-slate-900/[0.06]" />

        {/* Bottom Plot: Ep - r (aligned horizontally with F - r) */}
        <div>
          <div className="mb-0.5 flex items-center justify-between text-[10.5px] text-slate-500">
            <span className="font-semibold text-slate-700">Eₚ - r 分子势能曲线</span>
            <span className="text-indigo-700">r = r₀ 时 Eₚ 最小</span>
          </div>

          <svg viewBox={`0 0 ${SVG_W} ${EP_SVG_H}`} className="w-full overflow-visible">
            {/* Axis & zero line */}
            <line
              x1={PAD_L}
              y1={epZeroY}
              x2={PAD_L + PLOT_W}
              y2={epZeroY}
              stroke="rgba(15,23,42,0.32)"
              strokeWidth="1.1"
            />
            <line
              x1={PAD_L}
              y1={EP_PAD_T}
              x2={PAD_L}
              y2={EP_PAD_T + EP_PLOT_H}
              stroke="rgba(15,23,42,0.28)"
              strokeWidth="1.1"
            />

            {/* r = r0 vertical reference */}
            <line
              x1={eqX}
              y1={EP_PAD_T}
              x2={eqX}
              y2={EP_PAD_T + EP_PLOT_H}
              stroke="#059669"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.45"
            />

            {/* Minimum potential well marker at (r0, -ε) */}
            <circle cx={eqX} cy={epToY(-1)} r={2.4} fill="#059669" opacity="0.6" />

            {/* Total mechanical energy line during free oscillation */}
            {telemetry.isOscillating &&
              telemetry.eTotal >= EP_MIN &&
              telemetry.eTotal <= EP_MAX && (
                <line
                  x1={PAD_L}
                  y1={epToY(telemetry.eTotal)}
                  x2={PAD_L + PLOT_W}
                  y2={epToY(telemetry.eTotal)}
                  stroke="#d97706"
                  strokeWidth="1.1"
                  strokeDasharray="3 2"
                  opacity="0.7"
                />
              )}

            {/* Y labels */}
            <text x={PAD_L - 4} y={epZeroY + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
              0
            </text>
            <text
              x={PAD_L - 4}
              y={epToY(-1) + 3}
              textAnchor="end"
              fontSize="8.5"
              fill="#4f46e5"
            >
              −ε
            </text>

            {/* Ep curve */}
            <path
              d={curves.ep}
              fill="none"
              stroke="#4f46e5"
              strokeWidth="2.1"
              strokeLinecap="round"
            />

            {/* Synchronized live vertical cursor */}
            <line
              x1={liveX}
              y1={EP_PAD_T}
              x2={liveX}
              y2={EP_PAD_T + EP_PLOT_H}
              stroke="#0f172a"
              strokeWidth="1.15"
              strokeDasharray="2.5 2.5"
              opacity="0.5"
            />

            {showEpDot && (
              <>
                <circle cx={liveX} cy={liveEpY} r={6.5} fill="#4f46e5" opacity="0.22" />
                <circle
                  cx={liveX}
                  cy={liveEpY}
                  r={3.6}
                  fill="#4f46e5"
                  stroke="#ffffff"
                  strokeWidth="1.4"
                />
              </>
            )}

            {/* X axis ticks */}
            {[
              { r: 1.0, label: 'r₀' },
              { r: 1.5, label: '1.5r₀' },
              { r: 2.0, label: '2.0r₀' },
              { r: 2.5, label: '2.5r₀' },
            ].map((tick) => (
              <text
                key={tick.r}
                x={rToX(tick.r)}
                y={EP_PAD_T + EP_PLOT_H + 13}
                textAnchor={tick.r === 2.5 ? 'end' : 'middle'}
                fontSize="8.5"
                fontWeight={tick.r === 1.0 ? '600' : '400'}
                fill={tick.r === 1.0 ? '#047857' : '#64748b'}
              >
                {tick.label}
              </text>
            ))}
          </svg>
        </div>
      </div>

      {/* Quick Key-Point Jumps */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onJumpSeparation(0.88)}
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-rose-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          斥力区
        </button>
        <button
          type="button"
          onClick={() => onJumpSeparation(R_EQ)}
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-emerald-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          平衡 r₀
        </button>
        <button
          type="button"
          onClick={() => onJumpSeparation(Number(R_PEAK_ATTRACTION.toFixed(2)))}
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-blue-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          最大引力
        </button>
      </div>
    </div>
  );
};
