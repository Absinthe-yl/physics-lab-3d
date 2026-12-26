import React, { useCallback, useMemo, useRef } from 'react';
import { evaluateDynamicsAtForce } from '../physics';
import {
  BlockPlankConfig,
  BlockPlankTelemetry,
  FORCE_MAX_N,
  FORCE_MIN_N,
} from '../types';

interface MiniAFChartProps {
  config: BlockPlankConfig;
  telemetry: BlockPlankTelemetry;
  isAtCritical?: boolean;
  onForceScrub: (forceN: number) => void;
}

export const MiniAFChart: React.FC<MiniAFChartProps> = ({
  config,
  telemetry,
  isAtCritical = false,
  onForceScrub,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const svgW = 220;
  const svgH = 104;
  const padL = 24;
  const padR = 10;
  const padT = 10;
  const padB = 20;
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

  const { pathA, pathB, f1Clamped, f2Clamped, aAtF2 } = useMemo(() => {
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
        .map(
          ([f, a], idx) =>
            `${idx === 0 ? 'M' : 'L'} ${toX(f).toFixed(1)} ${toY(a).toFixed(1)}`
        )
        .join(' ');

    return {
      pathA: buildPath(ptsA),
      pathB: buildPath(ptsB),
      f1Clamped: f1,
      f2Clamped: f2,
      aAtF2: dAtF2.aA,
    };
  }, [config, telemetry.f1N, telemetry.f2N, aMax]);

  const scrubFromClientX = useCallback(
    (clientX: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * svgW;
      const frac = Math.max(0, Math.min(1, (svgX - padL) / plotW));
      const nextF =
        Math.round((FORCE_MIN_N + frac * (FORCE_MAX_N - FORCE_MIN_N)) * 10) / 10;
      onForceScrub(nextF);
    },
    [onForceScrub, plotW]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      draggingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      scrubFromClientX(e.clientX);
    },
    [scrubFromClientX]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!draggingRef.current) return;
      scrubFromClientX(e.clientX);
    },
    [scrubFromClientX]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const liveX = toX(config.forceN);
  const liveYA = toY(telemetry.aA);
  const liveYB = toY(telemetry.aB);
  const f1X = toX(f1Clamped);
  const f2X = toX(f2Clamped);
  const f2Y = toY(aAtF2);
  const f1Visible = telemetry.f1N > 0.08 && telemetry.f1N < fMax;
  const f2Visible = telemetry.f2N <= fMax + 1e-6;
  const nearCritical =
    isAtCritical || Math.abs(config.forceN - telemetry.f2N) < 0.22;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-[244px] rounded-[20px] px-3 py-2.5 text-slate-900 select-none">
      {/* Compact Header */}
      <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums">
        <span className="font-semibold tracking-tight text-slate-800">
          a - F 实时折线
        </span>
        <div className="flex items-center gap-2 text-[10.5px] font-semibold">
          <span className="text-rose-700">a<sub>A</sub></span>
          <span className="text-blue-700">a<sub>B</sub></span>
        </div>
      </div>

      {/* Interactive Scrubbable SVG */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${svgW} ${svgH}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full touch-none cursor-ew-resize overflow-visible"
        role="slider"
        aria-label="拖动折线调节拉力 F"
        aria-valuemin={FORCE_MIN_N}
        aria-valuemax={FORCE_MAX_N}
        aria-valuenow={config.forceN}
      >
        {/* Subtle horizontal grid */}
        {[0.5, 1].map((frac) => {
          const gy = padT + (1 - frac) * plotH;
          return (
            <line
              key={frac}
              x1={padL}
              y1={gy}
              x2={padL + plotW}
              y2={gy}
              stroke="rgba(15,23,42,0.07)"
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
          stroke="rgba(15,23,42,0.32)"
          strokeWidth="1.2"
        />
        <line
          x1={padL}
          y1={padT}
          x2={padL}
          y2={padT + plotH}
          stroke="rgba(15,23,42,0.32)"
          strokeWidth="1.2"
        />

        {/* Axis labels */}
        <text x={padL - 4} y={padT + plotH + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
          0
        </text>
        <text x={padL - 4} y={padT + 4} textAnchor="end" fontSize="8.5" fill="#64748b">
          {aMax}
        </text>
        <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="8.5" fill="#64748b">
          {fMax}N
        </text>

        {/* F₁ threshold guide when μ₂ > 0 */}
        {f1Visible && (
          <line
            x1={f1X}
            y1={padT}
            x2={f1X}
            y2={padT + plotH}
            stroke="#64748b"
            strokeWidth="1"
            strokeDasharray="2 2"
            opacity="0.45"
          />
        )}

        {/* Critical inflection F₂ vertical guide & label */}
        {f2Visible && (
          <>
            <line
              x1={f2X}
              y1={padT}
              x2={f2X}
              y2={padT + plotH}
              stroke="#be123c"
              strokeWidth={nearCritical ? '1.6' : '1'}
              strokeDasharray="2.5 2"
              opacity={nearCritical ? '0.85' : '0.5'}
            />
            <text
              x={f2X}
              y={padT + plotH + 14}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="#be123c"
            >
              F₂ {telemetry.f2N.toFixed(1)}N
            </text>
            {nearCritical && (
              <circle
                cx={f2X}
                cy={f2Y}
                r={9.5}
                fill="none"
                stroke="#e11d48"
                strokeWidth="1.6"
                opacity="0.7"
              />
            )}
          </>
        )}

        {/* a_B(F) blue curve */}
        <path
          d={pathB}
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* a_A(F) crimson curve */}
        <path
          d={pathA}
          fill="none"
          stroke="#be123c"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Live cursor */}
        <line
          x1={liveX}
          y1={padT}
          x2={liveX}
          y2={padT + plotH}
          stroke="#0f172a"
          strokeWidth="1.15"
          strokeDasharray="2 2"
          opacity="0.55"
        />

        {/* Glowing live markers */}
        <circle cx={liveX} cy={liveYB} r={6.5} fill="#2563eb" opacity="0.24" />
        <circle
          cx={liveX}
          cy={liveYB}
          r={3.5}
          fill="#2563eb"
          stroke="#ffffff"
          strokeWidth="1.4"
        />

        <circle cx={liveX} cy={liveYA} r={6.5} fill="#be123c" opacity="0.24" />
        <circle
          cx={liveX}
          cy={liveYA}
          r={3.5}
          fill="#be123c"
          stroke="#ffffff"
          strokeWidth="1.4"
        />
      </svg>

      {/* Compact live state footer */}
      <div className="mt-0.5 flex items-center justify-between text-[10.5px] font-medium tabular-nums">
        <span className="text-slate-600">F {config.forceN.toFixed(1)} N</span>
        <span
          className={
            nearCritical && f2Visible
              ? 'font-semibold text-rose-700'
              : telemetry.regime === 'slipping'
                ? 'font-semibold text-rose-700'
                : telemetry.regime === 'together'
                  ? 'font-semibold text-emerald-700'
                  : 'text-slate-500'
          }
        >
          {nearCritical && f2Visible ? '临界拐点 F₂' : telemetry.regimeLabel}
        </span>
      </div>
    </div>
  );
};
