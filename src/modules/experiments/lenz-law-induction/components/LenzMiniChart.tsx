import React from 'react';
import { GALVO_FULL_SCALE_MA, PHI_MAX_MWB } from '../physics';
import { LenzTelemetry } from '../types';

interface LenzMiniChartProps {
  telemetry: LenzTelemetry;
  compact?: boolean;
}

export const LenzMiniChart: React.FC<LenzMiniChartProps> = ({
  telemetry,
  compact = true,
}) => {
  const { history, verdict, fluxMwb, currentMa, forceDir } = telemetry;

  const width = compact ? 224 : 308;
  const height = compact ? 104 : 120;
  const padX = 8;
  const padY = 10;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const midY = padY + plotH * 0.5;

  const tEnd = history.length > 0 ? history[history.length - 1].t : 0;
  const tStart = tEnd - 6.0;

  const buildPath = (getVal: (s: { fluxMwb: number; currentMa: number }) => number, maxAbs: number) => {
    if (history.length < 2) {
      return `M ${padX} ${midY} L ${padX + plotW} ${midY}`;
    }
    return history
      .map((pt, idx) => {
        const fracX = Math.max(0, Math.min(1, (pt.t - tStart) / 6.0));
        const x = padX + fracX * plotW;
        const clamped = Math.max(-1, Math.min(1, getVal(pt) / maxAbs));
        const y = midY - clamped * (plotH * 0.44);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const fluxPath = buildPath((s) => s.fluxMwb, PHI_MAX_MWB * 1.15);
  const currentPath = buildPath((s) => s.currentMa, GALVO_FULL_SCALE_MA);

  const verdictBadge =
    verdict === 'oppose'
      ? {
          text: '磁通增大 → B感与B原反向 (增反)',
          cls: 'bg-rose-500/12 text-rose-700 ring-1 ring-rose-500/25',
        }
      : verdict === 'assist'
        ? {
            text: '磁通减小 → B感与B原同向 (减同)',
            cls: 'bg-blue-500/12 text-blue-700 ring-1 ring-blue-500/25',
          }
        : {
            text: '静止 → 无感应电流',
            cls: 'bg-slate-900/[0.05] text-slate-600 ring-1 ring-slate-900/[0.08]',
          };

  const forceText =
    forceDir === 1
      ? '来拒 向上斥力'
      : forceDir === -1
        ? '去留 向下引力'
        : '磁通不变 无磁力阻碍';

  return (
    <div className="space-y-2">
      {/* Instant Verdict Pill */}
      <div
        className={`rounded-xl px-2.5 py-1.5 text-[11.5px] font-semibold leading-snug text-center transition-colors ${verdictBadge.cls}`}
      >
        {verdictBadge.text}
      </div>

      {/* Live Dual Φ-t / I-t Waveform */}
      <div className="rounded-xl bg-white/75 p-2 ring-1 ring-slate-900/[0.06]">
        <div className="mb-1 flex items-center justify-between px-1 text-[10.5px] font-medium">
          <span className="text-blue-600 tabular-nums">
            Φ {fluxMwb >= 0 ? '+' : ''}
            {fluxMwb.toFixed(2)} mWb
          </span>
          <span className="text-emerald-600 tabular-nums">
            I {currentMa > 0 ? '+' : ''}
            {currentMa.toFixed(1)} mA
          </span>
        </div>

        <svg
          width="100%"
          viewBox={`0 0 ${width} ${height}`}
          className="block overflow-visible"
          aria-label="磁通量与感应电流实时曲线"
        >
          {/* Subtle gridlines */}
          <line
            x1={padX}
            y1={padY + plotH * 0.25}
            x2={padX + plotW}
            y2={padY + plotH * 0.25}
            stroke="rgba(148,163,184,0.22)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line
            x1={padX}
            y1={padY + plotH * 0.75}
            x2={padX + plotW}
            y2={padY + plotH * 0.75}
            stroke="rgba(148,163,184,0.22)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          {/* Zero baseline */}
          <line
            x1={padX}
            y1={midY}
            x2={padX + plotW}
            y2={midY}
            stroke="rgba(71,85,105,0.4)"
            strokeWidth="1"
          />

          {/* Φ(t) curve */}
          <path
            d={fluxPath}
            fill="none"
            stroke="#2563eb"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* I(t) curve */}
          <path
            d={currentPath}
            fill="none"
            stroke="#10b981"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <div className="mt-1 flex items-center justify-between px-1 text-[10px] text-slate-500">
          <span>蓝线 Φ(t) 绿线 I(t)</span>
          <span
            className={`font-medium ${
              forceDir === 1
                ? 'text-amber-600'
                : forceDir === -1
                  ? 'text-amber-700'
                  : 'text-slate-400'
            }`}
          >
            {forceText}
          </span>
        </div>
      </div>
    </div>
  );
};
