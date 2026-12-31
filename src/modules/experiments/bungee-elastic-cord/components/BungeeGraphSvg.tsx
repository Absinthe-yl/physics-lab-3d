import React, { useCallback, useMemo, useRef } from 'react';
import { evaluateGraphsAtDepth } from '../physics';
import { BungeeConfig, BungeeGraphTab, BungeeTelemetry } from '../types';

interface BungeeGraphSvgProps {
  tab: BungeeGraphTab;
  config: BungeeConfig;
  telemetry: BungeeTelemetry;
  compact?: boolean;
  onScrubDepth?: (xM: number) => void;
}

const TAB_STYLE: Record<
  BungeeGraphTab,
  { stroke: string; yLabel: string; negative: boolean }
> = {
  a: { stroke: '#e11d48', yLabel: '|a|', negative: false },
  Ek: { stroke: '#2563eb', yLabel: 'Ek', negative: false },
  Ep: { stroke: '#059669', yLabel: 'Ep', negative: true },
  E: { stroke: '#d97706', yLabel: 'E', negative: true },
};

export const BungeeGraphSvg: React.FC<BungeeGraphSvgProps> = ({
  tab,
  config,
  telemetry,
  compact = false,
  onScrubDepth,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const svgW = compact ? 228 : 168;
  const svgH = compact ? 112 : 98;
  const padL = compact ? 28 : 26;
  const padR = 10;
  const padT = 12;
  const padB = compact ? 20 : 18;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const { metrics } = telemetry;
  const style = TAB_STYLE[tab];
  const xMax = Math.max(0.1, metrics.xBottom);

  const { yMin, yMax, pathD, liveYVal } = useMemo(() => {
    let minV = 0;
    let maxV = 1;
    if (tab === 'a') {
      minV = 0;
      maxV = Math.max(config.g * 1.35, metrics.aBottom * 1.12);
    } else if (tab === 'Ek') {
      minV = 0;
      maxV = Math.max(1, metrics.ekMax * 1.15);
    } else if (tab === 'Ep') {
      minV = Math.min(-1, metrics.epBottom * 1.12);
      maxV = 0;
    } else {
      minV = Math.min(-1, metrics.eBottom * 1.15);
      maxV = 0;
    }

    const mapX = (xVal: number) =>
      padL + (Math.max(0, Math.min(xMax, xVal)) / xMax) * plotW;
    const mapY = (yVal: number) =>
      padT + plotH - ((yVal - minV) / Math.max(1e-6, maxV - minV)) * plotH;

    // Sample curve cleanly, ensuring exact critical knots are included
    const sampleXs: number[] = [];
    const samples = 56;
    for (let i = 0; i <= samples; i++) {
      sampleXs.push((i / samples) * xMax);
    }
    sampleXs.push(metrics.l0, metrics.xEq, metrics.xBottom);
    sampleXs.sort((a, b) => a - b);

    const pts: string[] = [];
    for (let i = 0; i < sampleXs.length; i++) {
      const xv = sampleXs[i];
      if (i > 0 && Math.abs(xv - sampleXs[i - 1]) < 1e-6) continue;
      const st = evaluateGraphsAtDepth(config, xv, metrics);
      const yv =
        tab === 'a'
          ? st.aMag
          : tab === 'Ek'
            ? st.ek
            : tab === 'Ep'
              ? st.ep
              : st.eTotal;
      pts.push(
        `${pts.length === 0 ? 'M' : 'L'} ${mapX(xv).toFixed(1)} ${mapY(yv).toFixed(1)}`
      );
    }

    const curYVal =
      tab === 'a'
        ? telemetry.aMag
        : tab === 'Ek'
          ? telemetry.ek
          : tab === 'Ep'
            ? telemetry.ep
            : telemetry.eTotal;

    return {
      yMin: minV,
      yMax: maxV,
      pathD: pts.join(' '),
      liveYVal: curYVal,
    };
  }, [tab, config, metrics, xMax, plotW, plotH, padL, padT, telemetry.aMag, telemetry.ek, telemetry.ep, telemetry.eTotal]);

  const toX = (xVal: number) =>
    padL + (Math.max(0, Math.min(xMax, xVal)) / xMax) * plotW;
  const toY = (yVal: number) =>
    padT + plotH - ((yVal - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

  const scrubFromClientX = useCallback(
    (clientX: number) => {
      if (!onScrubDepth || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * svgW;
      const frac = Math.max(0, Math.min(1, (svgX - padL) / plotW));
      onScrubDepth(frac * xMax);
    },
    [onScrubDepth, svgW, padL, plotW, xMax]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!onScrubDepth) return;
      draggingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      scrubFromClientX(e.clientX);
    },
    [onScrubDepth, scrubFromClientX]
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

  const zeroY = toY(0);
  const l0X = toX(metrics.l0);
  const eqX = toX(metrics.xEq);
  const botX = toX(metrics.xBottom);
  const liveX = toX(telemetry.x);
  const liveY = toY(liveYVal);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${svgW} ${svgH}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`w-full overflow-visible select-none ${
        onScrubDepth ? 'touch-none cursor-ew-resize' : ''
      }`}
    >
      {/* Horizontal axis at y = 0 */}
      <line
        x1={padL}
        y1={zeroY}
        x2={padL + plotW}
        y2={zeroY}
        stroke="rgba(15,23,42,0.34)"
        strokeWidth="1.15"
      />
      {/* Vertical axis at x = 0 */}
      <line
        x1={padL}
        y1={padT}
        x2={padL}
        y2={padT + plotH}
        stroke="rgba(15,23,42,0.34)"
        strokeWidth="1.15"
      />

      {/* Reference dashed line at |a| = g for a-x graph */}
      {tab === 'a' && (
        <>
          <line
            x1={padL}
            y1={toY(config.g)}
            x2={padL + plotW}
            y2={toY(config.g)}
            stroke="#64748b"
            strokeWidth="0.9"
            strokeDasharray="2.5 2.5"
            opacity="0.45"
          />
          <text
            x={padL - 4}
            y={toY(config.g) + 3}
            textAnchor="end"
            fontSize="8.5"
            fontWeight="600"
            fill="#64748b"
          >
            g
          </text>
        </>
      )}

      {/* Critical vertical guides: l₀, x平衡, x最底 */}
      <line
        x1={l0X}
        y1={padT}
        x2={l0X}
        y2={padT + plotH}
        stroke="#d97706"
        strokeWidth={telemetry.nearCritical === 'taut' ? '1.5' : '0.9'}
        strokeDasharray="2 2"
        opacity={telemetry.nearCritical === 'taut' ? '0.9' : '0.45'}
      />
      <line
        x1={eqX}
        y1={padT}
        x2={eqX}
        y2={padT + plotH}
        stroke="#059669"
        strokeWidth={telemetry.nearCritical === 'eq' ? '1.5' : '0.9'}
        strokeDasharray="2 2"
        opacity={telemetry.nearCritical === 'eq' ? '0.9' : '0.45'}
      />
      <line
        x1={botX}
        y1={padT}
        x2={botX}
        y2={padT + plotH}
        stroke="#e11d48"
        strokeWidth={telemetry.nearCritical === 'bottom' ? '1.5' : '0.9'}
        strokeDasharray="2 2"
        opacity={telemetry.nearCritical === 'bottom' ? '0.9' : '0.45'}
      />

      {/* Axis labels */}
      <text
        x={padL - 4}
        y={zeroY + 3}
        textAnchor="end"
        fontSize="8.5"
        fill="#64748b"
      >
        0
      </text>
      <text
        x={padL + 3}
        y={padT + 6}
        fontSize="8.5"
        fontWeight="600"
        fill="#475569"
      >
        {style.yLabel}
      </text>

      {/* Bottom critical x labels */}
      <text
        x={l0X}
        y={padT + plotH + 12}
        textAnchor="middle"
        fontSize="8"
        fontWeight="600"
        fill="#b45309"
      >
        l₀
      </text>
      <text
        x={eqX}
        y={padT + plotH + 12}
        textAnchor="middle"
        fontSize="8"
        fontWeight="600"
        fill="#047857"
      >
        x平
      </text>
      <text
        x={botX}
        y={padT + plotH + 12}
        textAnchor="end"
        fontSize="8"
        fontWeight="600"
        fill="#be123c"
      >
        x底
      </text>

      {/* Exact analytical curve */}
      <path
        d={pathD}
        fill="none"
        stroke={style.stroke}
        strokeWidth={compact ? '2.1' : '1.9'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Live vertical cursor */}
      <line
        x1={liveX}
        y1={padT}
        x2={liveX}
        y2={padT + plotH}
        stroke="#0f172a"
        strokeWidth="1"
        strokeDasharray="2 2"
        opacity="0.45"
      />

      {/* Live glowing dot */}
      <circle cx={liveX} cy={liveY} r={compact ? 6.5 : 5.5} fill={style.stroke} opacity="0.22" />
      <circle
        cx={liveX}
        cy={liveY}
        r={compact ? 3.5 : 3.0}
        fill={style.stroke}
        stroke="#ffffff"
        strokeWidth="1.4"
      />
    </svg>
  );
};
