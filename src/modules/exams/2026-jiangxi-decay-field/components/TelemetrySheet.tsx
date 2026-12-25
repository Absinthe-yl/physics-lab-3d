import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { DecayFieldSolver } from '../solver';
import { DecaySimState } from '../types';

interface TelemetrySheetProps {
  solver: DecayFieldSolver;
  state: DecaySimState;
  onSeek: (t: number) => void;
  onClose: () => void;
}

export const TelemetrySheet: React.FC<TelemetrySheetProps> = ({
  solver,
  state,
  onSeek,
  onClose,
}) => {
  const { summary, params } = solver;
  const dur = summary.totalDuration;

  const samples = useMemo(() => {
    const arr: DecaySimState[] = [];
    const n = 160;
    for (let i = 0; i <= n; i++) {
      arr.push(solver.sample((i / n) * dur));
    }
    return arr;
  }, [solver, dur]);

  const svgW = 280;
  const svgH = 148;
  const padL = 32;
  const padR = 10;
  const padT = 14;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const yMax = 0.62;
  const yMin = -0.58;
  const toX = (t: number) => padL + (t / dur) * plotW;
  const toY = (val: number) => padT + ((yMax - val) / (yMax - yMin)) * plotH;

  const pathThR = useMemo(
    () =>
      samples
        .map(
          (s, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.thRadialD).toFixed(1)}`
        )
        .join(' '),
    [samples, dur]
  );

  const pathAlphaY = useMemo(
    () =>
      samples
        .map(
          (s, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.alphaY).toFixed(1)}`
        )
        .join(' '),
    [samples, dur]
  );

  const cursorX = toX(state.t);

  const handleChartClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * svgW;
    const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
    onSeek(ratio * dur);
  };

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[356px] sm:w-[344px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">实时偏转与相切校验</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Symmetrical live distance readout */}
      <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 tabular-nums">
        <div className="flex flex-col items-start pr-3">
          <div className="text-[11px] font-semibold text-rose-700">
            新核 <sup>234</sup>Th 离轴距 r
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {state.thRadialD.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">d</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            上限 0.50 d（筒壁）
          </div>
          <div className="mt-0.5 text-[11px] text-rose-700/85">{state.thPhaseLabel}</div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px -translate-x-1/2 bg-slate-900/[0.08]" />

        <div className="flex flex-col items-end pl-3 text-right">
          <div className="text-[11px] font-semibold text-blue-700">
            α 粒子纵坐标 y<sub>α</sub>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {state.alphaY >= 0 ? '+' : ''}
              {state.alphaY.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">d</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            上限 +0.50 d（上板）
          </div>
          <div className="mt-0.5 text-[11px] text-blue-700/85">{state.alphaPhaseLabel}</div>
        </div>
      </div>

      {/* Tangency verification curve */}
      <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>离轴距 r 与纵坐标 y<sub>α</sub>（单位 d）</span>
          <div className="flex items-center gap-2.5 font-medium">
            <span className="text-rose-700">r</span>
            <span className="text-blue-700">y<sub>α</sub></span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          onClick={handleChartClick}
          className="w-full cursor-pointer overflow-visible select-none"
        >
          {/* Boundary tangent lines at +0.5d and -0.5d */}
          <line
            x1={padL}
            y1={toY(0.5)}
            x2={padL + plotW}
            y2={toY(0.5)}
            stroke="#059669"
            strokeWidth="1.15"
            strokeDasharray="4 3"
          />
          <line
            x1={padL}
            y1={toY(-0.5)}
            x2={padL + plotW}
            y2={toY(-0.5)}
            stroke="#94a3b8"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {[0.5, 0, -0.5].map((val) => {
            const y = toY(val);
            return (
              <g key={val}>
                {val === 0 && (
                  <line
                    x1={padL}
                    y1={y}
                    x2={padL + plotW}
                    y2={y}
                    stroke="rgba(15,23,42,0.26)"
                    strokeWidth="1.1"
                  />
                )}
                <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9" fill={val === 0.5 ? '#059669' : '#64748b'}>
                  {val === 0 ? '0' : `${val > 0 ? '+' : ''}${val}`}
                </text>
              </g>
            );
          })}

          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />

          <path d={pathThR} fill="none" stroke="#be123c" strokeWidth="1.8" strokeLinejoin="round" />
          <path d={pathAlphaY} fill="none" stroke="#2563eb" strokeWidth="1.8" strokeLinejoin="round" />

          {/* Cursor */}
          <line
            x1={cursorX}
            y1={padT}
            x2={cursorX}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth="1.1"
            strokeDasharray="2.5 2.5"
            opacity="0.55"
          />
          <circle
            cx={cursorX}
            cy={toY(state.thRadialD)}
            r={3.8}
            fill="#be123c"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
          <circle
            cx={cursorX}
            cy={toY(state.alphaY)}
            r={3.8}
            fill="#2563eb"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Key physical ratios */}
      <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] tabular-nums">
        <div className="rounded-2xl bg-white/58 px-2 py-2 ring-1 ring-white/75">
          <div className="text-slate-500">速率比 v<sub>α</sub>/v₁</div>
          <div className="mt-0.5 font-semibold text-slate-900">58.5 : 1</div>
        </div>
        <div className="rounded-2xl bg-white/58 px-2 py-2 ring-1 ring-white/75">
          <div className="text-slate-500">回旋半径 R</div>
          <div className="mt-0.5 font-semibold text-rose-700">{summary.thRadiusD.toFixed(2)} d</div>
        </div>
        <div className="rounded-2xl bg-white/58 px-2 py-2 ring-1 ring-white/75">
          <div className="text-slate-500">时间模式</div>
          <div className="mt-0.5 font-semibold text-blue-700">
            {params.timeMode === 'synced' ? '同步慢放' : '真实比例'}
          </div>
        </div>
      </div>
    </div>
  );
};
