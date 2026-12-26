import React from 'react';
import { ALL_LEVELS, LEVEL_TABLE } from '../physics';
import { EnergyLevelN, TransitionInfo } from '../types';

interface EnergyLevelDiagramProps {
  currentN: EnergyLevelN;
  ionized: boolean;
  hoveredN: EnergyLevelN | null;
  lastTransition: TransitionInfo | null;
  onSelectLevel: (target: EnergyLevelN | 'inf') => void;
  compact?: boolean;
}

/**
 * Proportional vertical Y positions (SVG viewBox height = 278) reflecting true Bohr spacing:
 * huge n=1 -> n=2 gap, progressively denser upper levels n=3..6 -> inf,
 * while guaranteeing >= 24px vertical click spacing so every level is effortless to click.
 */
const LEVEL_Y: Record<EnergyLevelN | 'inf', number> = {
  inf: 22,
  6: 48,
  5: 72,
  4: 98,
  3: 128,
  2: 168,
  1: 252,
};

const LINE_X1 = 36;
const LINE_X2 = 148;
const ARROW_X = 96;

export const EnergyLevelDiagram: React.FC<EnergyLevelDiagramProps> = ({
  currentN,
  ionized,
  hoveredN,
  lastTransition,
  onSelectLevel,
  compact = false,
}) => {
  const activeKey: EnergyLevelN | 'inf' = ionized ? 'inf' : currentN;

  const renderTransitionArrow = () => {
    if (!lastTransition) return null;
    const y1 = LEVEL_Y[lastTransition.fromN];
    const y2 = LEVEL_Y[lastTransition.toN];
    if (Math.abs(y2 - y1) < 2) return null;

    const isDown = y2 > y1;
    const tipOffset = isDown ? -7 : 7;
    const yEnd = y2 + tipOffset;
    const midY = (y1 + y2) / 2;
    const color = lastTransition.colorHex;

    return (
      <g className="pointer-events-none">
        {/* Glow underlay */}
        <line
          x1={ARROW_X}
          y1={y1}
          x2={ARROW_X}
          y2={yEnd}
          stroke={color}
          strokeWidth="5"
          strokeOpacity="0.22"
          strokeLinecap="round"
        />
        {/* Main arrow shaft */}
        <line
          x1={ARROW_X}
          y1={y1}
          x2={ARROW_X}
          y2={yEnd}
          stroke={color}
          strokeWidth="2.2"
          strokeDasharray={lastTransition.isIR ? '4 3' : undefined}
          strokeLinecap="round"
        />
        {/* Arrowhead */}
        <polygon
          points={
            isDown
              ? `${ARROW_X},${y2 - 1} ${ARROW_X - 4.5},${y2 - 9} ${ARROW_X + 4.5},${y2 - 9}`
              : `${ARROW_X},${y2 + 1} ${ARROW_X - 4.5},${y2 + 9} ${ARROW_X + 4.5},${y2 + 9}`
          }
          fill={color}
        />
        {/* Compact ΔE badge beside arrow */}
        <g transform={`translate(${ARROW_X + 7}, ${midY})`}>
          <rect
            x="0"
            y="-9.5"
            width="52"
            height="19"
            rx="9.5"
            fill="rgba(255,255,255,0.92)"
            stroke={color}
            strokeWidth="1"
            strokeOpacity="0.45"
          />
          <text
            x="26"
            y="3.5"
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="600"
            fill={color}
          >
            {lastTransition.deltaE.toFixed(2)} eV
          </text>
        </g>
      </g>
    );
  };

  return (
    <div
      className={
        compact
          ? 'liquid-glass-sheet pointer-events-auto w-[216px] rounded-[24px] p-3.5 text-slate-900'
          : 'rounded-[20px] bg-white/70 p-3 ring-1 ring-white/85 text-slate-900'
      }
    >
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[12.5px] font-semibold tracking-tight text-slate-900">
          氢原子能级图
        </span>
        <span className="text-[10.5px] font-medium text-slate-400">
          点击能级跃迁
        </span>
      </div>

      <svg
        viewBox="0 0 210 272"
        className="w-full select-none overflow-visible"
        role="img"
        aria-label="氢原子能级图"
      >
        {/* Column headers */}
        <text x="16" y="10" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#94a3b8">
          n
        </text>
        <text x="198" y="10" textAnchor="end" fontSize="9.5" fontWeight="600" fill="#94a3b8">
          E (eV)
        </text>

        {/* n = inf ionization threshold */}
        <g
          onClick={() => onSelectLevel('inf')}
          className="cursor-pointer group"
        >
          <rect
            x="4"
            y={LEVEL_Y.inf - 11}
            width="202"
            height="22"
            rx="6"
            fill={activeKey === 'inf' ? 'rgba(124,58,237,0.10)' : 'transparent'}
          />
          <text
            x="16"
            y={LEVEL_Y.inf + 3.5}
            textAnchor="middle"
            fontSize="11"
            fontWeight={activeKey === 'inf' ? '700' : '600'}
            fill={activeKey === 'inf' ? '#6d28d9' : '#64748b'}
          >
            ∞
          </text>
          <line
            x1={LINE_X1}
            y1={LEVEL_Y.inf}
            x2={LINE_X2}
            y2={LEVEL_Y.inf}
            stroke={activeKey === 'inf' ? '#7c3aed' : '#94a3b8'}
            strokeWidth={activeKey === 'inf' ? '2.2' : '1.4'}
            strokeDasharray="4 3"
          />
          <text
            x="198"
            y={LEVEL_Y.inf + 3.5}
            textAnchor="end"
            fontSize="10.5"
            fontWeight={activeKey === 'inf' ? '700' : '500'}
            fill={activeKey === 'inf' ? '#6d28d9' : '#64748b'}
          >
            0
          </text>
          {activeKey === 'inf' && (
            <circle
              cx={LINE_X1 + 14}
              cy={LEVEL_Y.inf}
              r="4.5"
              fill="#7c3aed"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          )}
        </g>

        {/* Bound levels n = 6 down to n = 1 */}
        {[...ALL_LEVELS].reverse().map((n) => {
          const info = LEVEL_TABLE[n];
          const y = LEVEL_Y[n];
          const isActive = !ionized && currentN === n;
          const isHovered = hoveredN === n;

          return (
            <g
              key={n}
              onClick={() => onSelectLevel(n)}
              className="cursor-pointer"
            >
              {/* Generous invisible hit area */}
              <rect
                x="4"
                y={y - 11}
                width="202"
                height="22"
                rx="6"
                fill={
                  isActive
                    ? 'rgba(37,99,235,0.10)'
                    : isHovered
                      ? 'rgba(14,165,233,0.08)'
                      : 'transparent'
                }
              />

              {/* Quantum number n */}
              <text
                x="16"
                y={y + 3.5}
                textAnchor="middle"
                fontSize="11"
                fontWeight={isActive ? '700' : '600'}
                fill={isActive ? '#1d4ed8' : isHovered ? '#0284c7' : '#475569'}
              >
                {n}
              </text>

              {/* Energy level horizontal bar */}
              <line
                x1={LINE_X1}
                y1={y}
                x2={LINE_X2}
                y2={y}
                stroke={isActive ? '#2563eb' : isHovered ? '#0ea5e9' : '#64748b'}
                strokeWidth={isActive ? '2.6' : isHovered ? '2.0' : '1.5'}
                strokeLinecap="round"
              />

              {/* Exact energy value */}
              <text
                x="198"
                y={y + 3.5}
                textAnchor="end"
                fontSize="10.5"
                fontWeight={isActive ? '700' : '500'}
                fill={isActive ? '#1d4ed8' : '#475569'}
              >
                {info.energyEv.toFixed(2)}
              </text>

              {/* Active electron indicator */}
              {isActive && (
                <g>
                  <circle
                    cx={LINE_X1 + 14}
                    cy={y}
                    r="7.5"
                    fill="#38bdf8"
                    fillOpacity="0.28"
                  />
                  <circle
                    cx={LINE_X1 + 14}
                    cy={y}
                    r="4.5"
                    fill="#2563eb"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                </g>
              )}
            </g>
          );
        })}

        {/* Transition arrow overlay */}
        {renderTransitionArrow()}
      </svg>

      {/* Compact spectral footer for latest transition */}
      {lastTransition ? (
        <div className="mt-1.5 flex items-center justify-between border-t border-slate-900/[0.07] pt-2 text-[11px] tabular-nums">
          <span className="font-semibold" style={{ color: lastTransition.colorHex }}>
            {lastTransition.seriesName} {lastTransition.lineName}
          </span>
          <span className="font-medium text-slate-600">
            λ = {Math.round(lastTransition.wavelengthNm)} nm
          </span>
        </div>
      ) : (
        <div className="mt-1.5 flex items-center justify-between border-t border-slate-900/[0.07] pt-2 text-[11px] text-slate-500 tabular-nums">
          <span>当前 n = {currentN}</span>
          <span>{LEVEL_TABLE[currentN].stateLabel}</span>
        </div>
      )}
    </div>
  );
};
