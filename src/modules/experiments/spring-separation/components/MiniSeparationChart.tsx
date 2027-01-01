import React, { useCallback, useMemo, useRef } from 'react';
import { computeSeparationMetrics } from '../physics';
import { SpringSeparationConfig, SpringTelemetry } from '../types';

interface MiniSeparationChartProps {
  config: SpringSeparationConfig;
  telemetry: SpringTelemetry;
  onSeek: (t: number) => void;
}

/**
 * Always-visible desktop mini-graph card for the spring separation & vertical
 * oscillator module. Supports direct click/drag scrubbing along the physical
 * coordinate axis to inspect the exact separation inflection point.
 */
export const MiniSeparationChart: React.FC<MiniSeparationChartProps> = ({
  config,
  telemetry,
  onSeek,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const svgW = 232;
  const svgH = 112;
  const padL = 26;
  const padR = 12;
  const padT = 14;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const metrics = useMemo(() => computeSeparationMetrics(config), [config]);

  const modeKind =
    config.mode === 'oscillator'
      ? 'oscillator'
      : config.separationSubMode === 'pull-up'
        ? 'pull-up'
        : 'compress-release';

  const chartData = useMemo(() => {
    if (modeKind === 'pull-up') {
      const a = Math.max(config.pullAccel, 0.05);
      const sSep = Math.max(0.005, (metrics.ySep ?? metrics.yEq) - metrics.yEq);
      const sEnd = 0.5 * a * metrics.duration * metrics.duration;
      const sMax = Math.max(sSep * 1.4, sEnd);
      const fMax = Math.max(metrics.fPullMax, metrics.normalInit, 12) * 1.18;

      const toX = (s: number) =>
        padL + (Math.max(0, Math.min(sMax, s)) / sMax) * plotW;
      const toY = (f: number) =>
        padT + plotH - (Math.max(0, Math.min(fMax, f)) / fMax) * plotH;

      const pathPull = [
        `M ${toX(0).toFixed(1)} ${toY(metrics.fPullMin).toFixed(1)}`,
        `L ${toX(sSep).toFixed(1)} ${toY(metrics.fPullMax).toFixed(1)}`,
        `L ${toX(sMax).toFixed(1)} ${toY(metrics.fPullMax).toFixed(1)}`,
      ].join(' ');

      const pathNormal = [
        `M ${toX(0).toFixed(1)} ${toY(metrics.normalInit).toFixed(1)}`,
        `L ${toX(sSep).toFixed(1)} ${toY(0).toFixed(1)}`,
        `L ${toX(sMax).toFixed(1)} ${toY(0).toFixed(1)}`,
      ].join(' ');

      const curS = Math.max(0, Math.min(sMax, 0.5 * a * telemetry.t * telemetry.t));

      return {
        kind: 'pull-up' as const,
        sSep,
        sMax,
        fMax,
        sepX: toX(sSep),
        sepPullY: toY(metrics.fPullMax),
        sepNormalY: toY(0),
        pathPull,
        pathNormal,
        liveX: toX(curS),
        livePullY: toY(telemetry.pullForceN),
        liveNormalY: toY(telemetry.normalForceN),
      };
    }

    if (modeKind === 'compress-release') {
      const xInit = Math.max(0.05, -metrics.yInit);
      const yInit = -xInit;
      const nMax = Math.max(metrics.normalInit, 10) * 1.18;

      const toX = (y: number) =>
        padL + (Math.max(0, Math.min(xInit, y - yInit)) / xInit) * plotW;
      const toY = (n: number) =>
        padT + plotH - (Math.max(0, Math.min(nMax, n)) / nMax) * plotH;

      const yReach = metrics.willSeparate
        ? 0
        : Math.min(0, 2 * metrics.yEq - yInit);
      const totalM = config.massA + config.massB;
      const nReach = metrics.willSeparate
        ? 0
        : Math.max(0, (config.massA / totalM) * config.stiffnessK * (-yReach));

      const pathNormal = `M ${toX(yInit).toFixed(1)} ${toY(metrics.normalInit).toFixed(1)} L ${toX(yReach).toFixed(1)} ${toY(nReach).toFixed(1)}`;
      const pathDashedExt = !metrics.willSeparate
        ? `M ${toX(yReach).toFixed(1)} ${toY(nReach).toFixed(1)} L ${toX(0).toFixed(1)} ${toY(0).toFixed(1)}`
        : null;

      const curY = Math.max(yInit, Math.min(0, telemetry.yB));

      return {
        kind: 'compress-release' as const,
        yInit,
        yReach,
        nMax,
        eqX: toX(metrics.yEq),
        reachX: toX(yReach),
        reachY: toY(nReach),
        natX: toX(0),
        natY: toY(0),
        pathNormal,
        pathDashedExt,
        liveX: toX(curY),
        liveNormalY: toY(Math.max(0, telemetry.normalForceN)),
      };
    }

    // Oscillator mode: F回(x) = -kx
    const absAmp = Math.max(0.06, Math.abs(config.oscAmplitudeM));
    const fMax = Math.max(config.stiffnessK * absAmp, 5) * 1.18;

    const toX = (x: number) =>
      padL + ((Math.max(-absAmp, Math.min(absAmp, x)) + absAmp) / (2 * absAmp)) * plotW;
    const toY = (f: number) =>
      padT + plotH * 0.5 - (Math.max(-fMax, Math.min(fMax, f)) / fMax) * (plotH * 0.46);

    const pathRestoring = `M ${toX(-absAmp).toFixed(1)} ${toY(config.stiffnessK * absAmp).toFixed(1)} L ${toX(absAmp).toFixed(1)} ${toY(-config.stiffnessK * absAmp).toFixed(1)}`;

    return {
      kind: 'oscillator' as const,
      absAmp,
      fMax,
      midX: padL + plotW * 0.5,
      midY: padT + plotH * 0.5,
      pathRestoring,
      liveX: toX(telemetry.dispFromEq),
      liveY: toY(telemetry.restoringForceN),
    };
  }, [
    modeKind,
    config,
    metrics,
    telemetry.t,
    telemetry.pullForceN,
    telemetry.normalForceN,
    telemetry.yB,
    telemetry.dispFromEq,
    telemetry.restoringForceN,
    plotW,
    plotH,
  ]);

  const scrubFromClientX = useCallback(
    (clientX: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * svgW;
      const frac = Math.max(0, Math.min(1, (svgX - padL) / plotW));

      if (modeKind === 'pull-up') {
        const a = Math.max(config.pullAccel, 0.05);
        const sSep = Math.max(0.005, (metrics.ySep ?? metrics.yEq) - metrics.yEq);
        const sEnd = 0.5 * a * metrics.duration * metrics.duration;
        const sMax = Math.max(sSep * 1.4, sEnd);
        const targetS = frac * sMax;
        const targetT = Math.min(metrics.duration, Math.sqrt((2 * targetS) / a));
        onSeek(targetT);
        return;
      }

      if (modeKind === 'compress-release') {
        const xInit = Math.max(0.05, -metrics.yInit);
        const targetY = metrics.yInit + frac * xInit;
        const amp = Math.max(1e-5, metrics.yEq - metrics.yInit);
        const totalM = config.massA + config.massB;
        const omegaAB = Math.sqrt(config.stiffnessK / totalM);
        const cosVal = Math.max(-1, Math.min(1, (metrics.yEq - targetY) / amp));
        let targetT = Math.acos(cosVal) / omegaAB;
        if (metrics.willSeparate && metrics.tSep !== null && frac > 0.985) {
          targetT = metrics.tSep;
        }
        onSeek(Math.max(0, Math.min(metrics.duration, targetT)));
        return;
      }

      // Oscillator mode: map x in [-absAmp, +absAmp] to first half-cycle
      const amp = config.oscAmplitudeM;
      const absAmp = Math.max(0.06, Math.abs(amp));
      const targetX = -absAmp + frac * (2 * absAmp);
      const omega = Math.sqrt(config.stiffnessK / config.oscMass);
      const signAmp = Math.abs(amp) < 1e-4 ? -absAmp : amp;
      const cosVal = Math.max(-1, Math.min(1, targetX / signAmp));
      const targetT = Math.acos(cosVal) / omega;
      onSeek(Math.max(0, Math.min(telemetry.duration, targetT)));
    },
    [modeKind, config, metrics, telemetry.duration, onSeek, plotW]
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

  const nearSep = telemetry.atSeparationInstant || telemetry.isFreezeHighlighting;
  const compCm = Math.max(0, -telemetry.yB) * 100;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full rounded-[20px] px-3 py-2.5 text-slate-900 select-none">
      {/* Compact Header */}
      <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums">
        <span className="font-semibold tracking-tight text-slate-800">
          {modeKind === 'pull-up'
            ? 'F拉 / N - s 临界折线'
            : modeKind === 'compress-release'
              ? '支持力 N - y 弹起曲线'
              : '回复力 F回 - x 图像'}
        </span>
        {modeKind === 'pull-up' && (
          <div className="flex items-center gap-2 text-[10.5px] font-semibold">
            <span className="text-blue-700">F拉</span>
            <span className="text-rose-700">N</span>
          </div>
        )}
        {modeKind === 'compress-release' && (
          <span className="text-[10.5px] font-semibold text-rose-700">N</span>
        )}
        {modeKind === 'oscillator' && (
          <span className="text-[10.5px] font-semibold text-rose-700">F回 = -kx</span>
        )}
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
        aria-label="拖动图像同步定位过程时刻"
        aria-valuemin={0}
        aria-valuemax={Number(telemetry.duration.toFixed(2))}
        aria-valuenow={Number(telemetry.t.toFixed(2))}
      >
        {chartData.kind === 'pull-up' && (
          <>
            {/* Horizontal subtle grid */}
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
              stroke="rgba(15,23,42,0.34)"
              strokeWidth="1.2"
            />
            <line
              x1={padL}
              y1={padT}
              x2={padL}
              y2={padT + plotH}
              stroke="rgba(15,23,42,0.34)"
              strokeWidth="1.2"
            />

            {/* Axis Labels */}
            <text x={padL - 4} y={padT + plotH + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
              0
            </text>
            <text x={padL - 4} y={padT + 4} textAnchor="end" fontSize="8.5" fill="#64748b">
              F
            </text>
            <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="8.5" fill="#64748b">
              s
            </text>

            {/* Vertical Amber Dashed Separation Line */}
            <line
              x1={chartData.sepX}
              y1={padT - 2}
              x2={chartData.sepX}
              y2={padT + plotH}
              stroke="#d97706"
              strokeWidth={nearSep ? '1.8' : '1.2'}
              strokeDasharray="3 2.5"
              opacity={nearSep ? '0.95' : '0.7'}
            />
            <text
              x={Math.min(padL + plotW - 22, Math.max(padL + 26, chartData.sepX))}
              y={padT + plotH + 14}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="#b45309"
            >
              分离 N = 0
            </text>

            {/* Curves: F拉(s) blue, N(s) crimson */}
            <path
              d={chartData.pathPull}
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={chartData.pathNormal}
              fill="none"
              stroke="#be123c"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Inflection highlight rings when near separation */}
            {nearSep && (
              <>
                <circle
                  cx={chartData.sepX}
                  cy={chartData.sepPullY}
                  r={8.5}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="1.6"
                  opacity="0.85"
                />
                <circle
                  cx={chartData.sepX}
                  cy={chartData.sepNormalY}
                  r={8.5}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="1.6"
                  opacity="0.85"
                />
              </>
            )}

            {/* Live vertical playhead */}
            <line
              x1={chartData.liveX}
              y1={padT}
              x2={chartData.liveX}
              y2={padT + plotH}
              stroke="#0f172a"
              strokeWidth="1.1"
              strokeDasharray="2 2"
              opacity="0.45"
            />

            {/* Live moving dots */}
            <circle cx={chartData.liveX} cy={chartData.livePullY} r={6} fill="#2563eb" opacity="0.22" />
            <circle
              cx={chartData.liveX}
              cy={chartData.livePullY}
              r={3.4}
              fill="#2563eb"
              stroke="#ffffff"
              strokeWidth="1.4"
            />
            <circle cx={chartData.liveX} cy={chartData.liveNormalY} r={6} fill="#be123c" opacity="0.22" />
            <circle
              cx={chartData.liveX}
              cy={chartData.liveNormalY}
              r={3.4}
              fill="#be123c"
              stroke="#ffffff"
              strokeWidth="1.4"
            />
          </>
        )}

        {chartData.kind === 'compress-release' && (
          <>
            {/* Horizontal subtle grid */}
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
              stroke="rgba(15,23,42,0.34)"
              strokeWidth="1.2"
            />
            <line
              x1={padL}
              y1={padT}
              x2={padL}
              y2={padT + plotH}
              stroke="rgba(15,23,42,0.34)"
              strokeWidth="1.2"
            />

            {/* Axis labels */}
            <text x={padL - 4} y={padT + plotH + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
              0
            </text>
            <text x={padL - 4} y={padT + 4} textAnchor="end" fontSize="8.5" fill="#64748b">
              N
            </text>
            <text x={padL} y={padT + plotH + 14} textAnchor="start" fontSize="8.5" fill="#64748b">
              y初
            </text>
            <text x={chartData.eqX} y={padT + plotH + 14} textAnchor="middle" fontSize="8.5" fill="#2563eb">
              y平
            </text>
            <text
              x={padL + plotW}
              y={padT + plotH + 14}
              textAnchor="end"
              fontSize="8.5"
              fontWeight="700"
              fill={metrics.willSeparate ? '#b45309' : '#059669'}
            >
              原长
            </text>

            {/* Equilibrium vertical guide */}
            <line
              x1={chartData.eqX}
              y1={padT}
              x2={chartData.eqX}
              y2={padT + plotH}
              stroke="#2563eb"
              strokeWidth="1"
              strokeDasharray="2 2"
              opacity="0.35"
            />

            {/* Separation or turn-around marker */}
            {metrics.willSeparate ? (
              <>
                <line
                  x1={chartData.natX}
                  y1={padT - 2}
                  x2={chartData.natX}
                  y2={padT + plotH}
                  stroke="#d97706"
                  strokeWidth={nearSep ? '1.8' : '1.2'}
                  strokeDasharray="3 2.5"
                  opacity={nearSep ? '0.95' : '0.7'}
                />
                {nearSep && (
                  <circle
                    cx={chartData.natX}
                    cy={chartData.natY}
                    r={8.5}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="1.6"
                    opacity="0.85"
                  />
                )}
              </>
            ) : (
              <>
                {chartData.pathDashedExt && (
                  <path
                    d={chartData.pathDashedExt}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth="1.4"
                    strokeDasharray="3 3"
                  />
                )}
                <line
                  x1={chartData.reachX}
                  y1={padT}
                  x2={chartData.reachX}
                  y2={padT + plotH}
                  stroke="#64748b"
                  strokeWidth="1"
                  strokeDasharray="2.5 2"
                  opacity="0.6"
                />
                <circle
                  cx={chartData.reachX}
                  cy={chartData.reachY}
                  r={3.2}
                  fill="#ffffff"
                  stroke="#be123c"
                  strokeWidth="1.6"
                />
                <text
                  x={Math.min(padL + plotW - 18, chartData.reachX)}
                  y={Math.max(padT + 9, chartData.reachY - 7)}
                  textAnchor="middle"
                  fontSize="8"
                  fontWeight="600"
                  fill="#475569"
                >
                  最高点 N&gt;0
                </text>
              </>
            )}

            {/* N(y) curve */}
            <path
              d={chartData.pathNormal}
              fill="none"
              stroke="#be123c"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {/* Live playhead & dot */}
            <line
              x1={chartData.liveX}
              y1={padT}
              x2={chartData.liveX}
              y2={padT + plotH}
              stroke="#0f172a"
              strokeWidth="1.1"
              strokeDasharray="2 2"
              opacity="0.45"
            />
            <circle cx={chartData.liveX} cy={chartData.liveNormalY} r={6.2} fill="#be123c" opacity="0.24" />
            <circle
              cx={chartData.liveX}
              cy={chartData.liveNormalY}
              r={3.6}
              fill="#be123c"
              stroke="#ffffff"
              strokeWidth="1.4"
            />
          </>
        )}

        {chartData.kind === 'oscillator' && (
          <>
            {/* Center axes */}
            <line
              x1={padL}
              y1={chartData.midY}
              x2={padL + plotW}
              y2={chartData.midY}
              stroke="rgba(15,23,42,0.34)"
              strokeWidth="1.2"
            />
            <line
              x1={chartData.midX}
              y1={padT}
              x2={chartData.midX}
              y2={padT + plotH}
              stroke="rgba(15,23,42,0.34)"
              strokeWidth="1.2"
            />

            <text x={chartData.midX - 5} y={padT + 6} textAnchor="end" fontSize="8.5" fill="#64748b">
              F回
            </text>
            <text x={padL + plotW} y={chartData.midY + 12} textAnchor="end" fontSize="8.5" fill="#64748b">
              +A
            </text>
            <text x={padL} y={chartData.midY + 12} textAnchor="start" fontSize="8.5" fill="#64748b">
              -A
            </text>

            {/* F回 = -kx line */}
            <path
              d={chartData.pathRestoring}
              fill="none"
              stroke="#be123c"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {/* Live dot */}
            <circle cx={chartData.liveX} cy={chartData.liveY} r={6.5} fill="#be123c" opacity="0.24" />
            <circle
              cx={chartData.liveX}
              cy={chartData.liveY}
              r={3.6}
              fill="#be123c"
              stroke="#ffffff"
              strokeWidth="1.4"
            />
          </>
        )}
      </svg>

      {/* Crisp 1-line live readout footer */}
      <div className="mt-1 border-t border-slate-900/[0.06] pt-1.5 text-[10.5px] font-semibold tabular-nums">
        {modeKind === 'pull-up' ? (
          nearSep ? (
            <div className="text-amber-700">
              分离临界 弹簧仍压缩 Δx = {compCm.toFixed(1)} cm
            </div>
          ) : telemetry.isSeparated ? (
            <div className="text-blue-700">
              已分离，F拉 恒定 {telemetry.pullForceN.toFixed(1)} N
            </div>
          ) : (
            <div className="text-slate-700">
              此时弹簧仍压缩 Δx = {compCm.toFixed(1)} cm
            </div>
          )
        ) : modeKind === 'compress-release' ? (
          metrics.willSeparate ? (
            <div className={nearSep ? 'text-amber-700' : 'text-emerald-700'}>
              {nearSep
                ? '原长处分离 N = 0'
                : telemetry.isSeparated
                  ? '已于原长处分离 A 竖直上抛'
                  : 'x初 ≥ 2x平 ⇒ 原长处分离'}
            </div>
          ) : (
            <div className="text-slate-600">
              x初 &lt; 2x平 ⇒ 始终不分离
            </div>
          )
        ) : (
          <div className="flex items-center justify-between text-slate-700">
            <span>x = {(telemetry.dispFromEq * 100).toFixed(1)} cm</span>
            <span className="text-rose-700">
              F回 = {telemetry.restoringForceN >= 0 ? '+' : ''}
              {telemetry.restoringForceN.toFixed(1)} N
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
