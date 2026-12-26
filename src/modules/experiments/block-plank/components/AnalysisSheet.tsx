import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { evaluateDynamicsAtForce } from '../physics';
import {
  BlockPlankConfig,
  BlockPlankTelemetry,
  FORCE_MAX_N,
} from '../types';

interface AnalysisSheetProps {
  config: BlockPlankConfig;
  telemetry: BlockPlankTelemetry;
  onDemoPreset: (patch: Partial<BlockPlankConfig>, autoPlay?: boolean) => void;
  onClose: () => void;
}

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  config,
  telemetry,
  onDemoPreset,
  onClose,
}) => {
  const equalAccel = Math.abs(telemetry.aA - telemetry.aB) < 0.02;
  const compareSign = equalAccel ? '=' : '<';

  // Exact a - F piecewise-linear SVG coordinates
  const svgW = 268;
  const svgH = 148;
  const padL = 32;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const fMax = FORCE_MAX_N;
  const dynAtMax = useMemo(
    () => evaluateDynamicsAtForce(config, fMax),
    [config]
  );
  const aMax = Math.max(
    6,
    Math.ceil((Math.max(dynAtMax.aB, telemetry.aAMax + 2) + 0.5) / 2) * 2
  );

  const toX = (f: number) =>
    padL + (Math.max(0, Math.min(fMax, f)) / fMax) * plotW;
  const toY = (a: number) =>
    padT + plotH - (Math.max(0, Math.min(aMax, a)) / aMax) * plotH;

  const { pathA, pathB, f1Clamped, f2Clamped } = useMemo(() => {
    const f1 = Math.min(fMax, Math.max(0, telemetry.f1N));
    const f2 = Math.min(fMax, Math.max(f1, telemetry.f2N));
    const dAtF2 = evaluateDynamicsAtForce(config, f2);
    const dAtEnd = evaluateDynamicsAtForce(config, fMax);

    const ptsA: [number, number][] = [
      [0, 0],
      [f1, 0],
      [f2, dAtF2.aA],
      [fMax, dAtEnd.aA],
    ];
    const ptsB: [number, number][] = [
      [0, 0],
      [f1, 0],
      [f2, dAtF2.aB],
      [fMax, dAtEnd.aB],
    ];

    const buildPath = (pts: [number, number][]) =>
      pts
        .map(([f, a], idx) => `${idx === 0 ? 'M' : 'L'} ${toX(f).toFixed(1)} ${toY(a).toFixed(1)}`)
        .join(' ');

    return {
      pathA: buildPath(ptsA),
      pathB: buildPath(ptsB),
      f1Clamped: f1,
      f2Clamped: f2,
    };
  }, [config, telemetry.f1N, telemetry.f2N, aMax]);

  const liveX = toX(config.forceN);
  const liveYA = toY(telemetry.aA);
  const liveYB = toY(telemetry.aB);
  const f2X = toX(f2Clamped);
  const f1X = toX(f1Clamped);
  const f2Visible = telemetry.f2N <= fMax + 1e-6;
  const f1Visible = telemetry.f1N > 0.08 && telemetry.f1N < fMax;

  const togetherForce = Math.round(
    Math.min(fMax, Math.max(0.5, (telemetry.f1N + telemetry.f2N) * 0.5)) * 10
  ) / 10;
  const criticalForce = Math.round(Math.min(fMax, telemetry.f2N) * 10) / 10;
  const slipForce = Math.round(Math.min(fMax, telemetry.f2N + 2.0) * 10) / 10;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[360px] sm:w-[348px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">数据与折线</span>
          <span
            className={`ml-2 text-[11.5px] font-semibold ${
              telemetry.regime === 'slipping'
                ? 'text-rose-700'
                : telemetry.regime === 'together'
                  ? 'text-emerald-700'
                  : 'text-slate-500'
            }`}
          >
            {telemetry.regimeLabel}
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

      {/* Symmetrical Acceleration Comparison Card */}
      <div className="relative mb-3 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="flex flex-col items-start pr-4">
          <div className="text-[11px] font-semibold text-rose-700">物块加速度 a<sub>A</sub></div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.aA.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">m/s²</span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            v<sub>A</sub> {telemetry.vA.toFixed(2)} m/s
          </div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
          <div className="h-full w-px bg-slate-900/[0.08]" />
          <span
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold shadow-xs ring-1 ${
              equalAccel
                ? 'bg-emerald-50 text-emerald-600 ring-emerald-200/80'
                : 'bg-rose-50 text-rose-600 ring-rose-200/80'
            }`}
          >
            {compareSign}
          </span>
        </div>

        <div className="flex flex-col items-end pl-4 text-right">
          <div className="text-[11px] font-semibold text-blue-700">木板加速度 a<sub>B</sub></div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.aB.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">m/s²</span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            v<sub>B</sub> {telemetry.vB.toFixed(2)} m/s
          </div>
        </div>
      </div>

      {/* Relative Displacement & Frictional Heat Row */}
      <div className="mb-3 grid grid-cols-2 gap-2 tabular-nums">
        <div className="rounded-[16px] bg-white/58 px-3 py-2 ring-1 ring-white/80">
          <div className="text-[10.5px] font-medium text-slate-500">相对滑移 x<sub>相对</sub></div>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-[16px] font-semibold text-slate-900">
              {telemetry.xRel.toFixed(2)}
            </span>
            <span className="text-[10.5px] text-slate-400">
              / {telemetry.lAvail.toFixed(2)} m
            </span>
          </div>
        </div>
        <div className="rounded-[16px] bg-white/58 px-3 py-2 ring-1 ring-white/80">
          <div className="text-[10.5px] font-medium text-slate-500">摩擦生热 Q</div>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-[16px] font-semibold text-amber-700">
              {telemetry.heatQ.toFixed(2)}
            </span>
            <span className="text-[10.5px] text-slate-400">J</span>
          </div>
        </div>
      </div>

      {/* Live a - F Critical Piecewise-Linear Graph */}
      <div className="mb-3 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums">
          <span className="font-medium text-slate-600">a - F 临界折线</span>
          <div className="flex items-center gap-2.5 text-[10.5px] font-semibold">
            <span className="text-rose-700">a<sub>A</sub> 平台</span>
            <span className="text-blue-700">a<sub>B</sub> 折线</span>
          </div>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {/* Horizontal grid lines */}
          {[0.25, 0.5, 0.75, 1].map((frac) => {
            const gy = padT + (1 - frac) * plotH;
            return (
              <line
                key={frac}
                x1={padL}
                y1={gy}
                x2={padL + plotW}
                y2={gy}
                stroke="rgba(15,23,42,0.06)"
                strokeWidth="1"
              />
            );
          })}

          {/* Axes */}
          <line
            x1={padL}
            y1={padT + plotH}
            x2={padL + plotW}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.3)"
            strokeWidth="1.2"
          />
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.3)"
            strokeWidth="1.2"
          />

          {/* Axis labels */}
          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            {aMax}
          </text>
          <text x={padL - 5} y={padT + plotH / 2 + 3} textAnchor="end" fontSize="8.5" fill="#94a3b8">
            {(aMax / 2).toFixed(0)}
          </text>
          <text x={padL + plotW} y={padT + plotH + 15} textAnchor="end" fontSize="9" fill="#64748b">
            {fMax} N
          </text>

          {/* Threshold F₁ guide line (when μ₂ > 0) */}
          {f1Visible && (
            <>
              <line
                x1={f1X}
                y1={padT}
                x2={f1X}
                y2={padT + plotH}
                stroke="#64748b"
                strokeWidth="1"
                strokeDasharray="2.5 2.5"
                opacity="0.45"
              />
              <text
                x={f1X}
                y={padT + plotH + 15}
                textAnchor="middle"
                fontSize="8.5"
                fill="#64748b"
              >
                F₁
              </text>
            </>
          )}

          {/* Critical F₂ vertical guide line */}
          {f2Visible && (
            <>
              <line
                x1={f2X}
                y1={padT}
                x2={f2X}
                y2={padT + plotH}
                stroke="#be123c"
                strokeWidth="1"
                strokeDasharray="3 2.5"
                opacity="0.48"
              />
              <text
                x={f2X}
                y={padT + plotH + 15}
                textAnchor="middle"
                fontSize="9"
                fontWeight="600"
                fill="#be123c"
              >
                F₂ {telemetry.f2N.toFixed(1)}
              </text>
            </>
          )}

          {/* a_B(F) cobalt piecewise-linear curve (steeper slope 1/M after F₂) */}
          <path
            d={pathB}
            fill="none"
            stroke="#2563eb"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* a_A(F) crimson piecewise-linear curve (flat plateau μ₁g after F₂) */}
          <path
            d={pathA}
            fill="none"
            stroke="#be123c"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Live moving vertical cursor at current F */}
          <line
            x1={liveX}
            y1={padT}
            x2={liveX}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth="1.2"
            strokeDasharray="2.5 2.5"
            opacity="0.55"
          />

          {/* Live markers on a_B and a_A */}
          <circle cx={liveX} cy={liveYB} r={6.5} fill="#2563eb" opacity="0.2" />
          <circle
            cx={liveX}
            cy={liveYB}
            r={3.6}
            fill="#2563eb"
            stroke="#ffffff"
            strokeWidth="1.5"
          />

          <circle cx={liveX} cy={liveYA} r={6.5} fill="#be123c" opacity="0.2" />
          <circle
            cx={liveX}
            cy={liveYA}
            r={3.6}
            fill="#be123c"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Concise Critical Threshold Formula Card */}
      <div className="mb-3 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">临界拉力 F₂ = (μ₁ + μ₂)(M + m)g</span>
          <span className="font-semibold text-rose-700">{telemetry.f2N.toFixed(2)} N</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">最大共速加速度 μ₁g</span>
          <span className="font-semibold text-slate-900">{telemetry.aAMax.toFixed(2)} m/s²</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">板间摩擦力 f<sub>AB</sub></span>
          <span className="font-semibold text-slate-900">{telemetry.fAB.toFixed(2)} N</span>
        </div>
      </div>

      {/* Quick Verification Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onDemoPreset({ forceN: togetherForce }, true)}
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          共速 {togetherForce.toFixed(1)}N
        </button>
        <button
          type="button"
          onClick={() => onDemoPreset({ forceN: criticalForce }, true)}
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-rose-700 ring-1 ring-rose-200/90 transition hover:bg-white cursor-pointer"
        >
          临界 F₂
        </button>
        <button
          type="button"
          onClick={() => onDemoPreset({ forceN: slipForce }, true)}
          className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          滑动 {slipForce.toFixed(1)}N
        </button>
      </div>
    </div>
  );
};
