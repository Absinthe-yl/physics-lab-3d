import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { computeSlipTension } from '../physics';
import {
  DryingRackConfig,
  DryingRackTelemetry,
  RACK_MIN_SPAN_M,
} from '../types';

interface AnalysisSheetProps {
  config: DryingRackConfig;
  telemetry: DryingRackTelemetry;
  onDemoPreset: (patch: Partial<DryingRackConfig>) => void;
  onClose: () => void;
}

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  config,
  telemetry,
  onDemoPreset,
  onClose,
}) => {
  const isSlip = config.knotMode === 'slip';
  const equalTension = Math.abs(telemetry.t1N - telemetry.t2N) < 0.05;
  const compareSign = equalTension
    ? '='
    : telemetry.t1N > telemetry.t2N
      ? '>'
      : '<';

  // Exact T-d curve for slip-knot mode (d from 0.8 m to L - 0.16 m)
  const svgW = 264;
  const svgH = 136;
  const padL = 32;
  const padR = 12;
  const padT = 12;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const dMin = RACK_MIN_SPAN_M;
  const dMax = Math.min(2.45, config.ropeLengthM - 0.14);
  const tMax = Math.max(
    45,
    Math.ceil((computeSlipTension(dMax, config.ropeLengthM, telemetry.weightN) + 4) / 10) * 10
  );

  const toX = (d: number) =>
    padL + ((Math.max(dMin, Math.min(dMax, d)) - dMin) / Math.max(0.1, dMax - dMin)) * plotW;
  const toY = (tVal: number) =>
    padT + plotH - (Math.min(tMax, Math.max(0, tVal)) / tMax) * plotH;

  const curvePath = useMemo(() => {
    const pts: string[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const d = dMin + (i / steps) * (dMax - dMin);
      const tVal = computeSlipTension(d, config.ropeLengthM, telemetry.weightN);
      pts.push(`${i === 0 ? 'M' : 'L'} ${toX(d).toFixed(1)} ${toY(tVal).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [dMin, dMax, config.ropeLengthM, telemetry.weightN, tMax]);

  const liveX = toX(config.spanM);
  const liveY1 = toY(telemetry.t1N);
  const liveY2 = toY(telemetry.t2N);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[356px] sm:w-[344px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">数据与规律</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {isSlip ? '活结模型' : '死结对照'}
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

      {/* Symmetrical Tension Comparison Card */}
      <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="flex flex-col items-start pr-4">
          <div className="text-[11px] font-semibold text-rose-700">左绳拉力 T₁</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.t1N.toFixed(1)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">N</span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            θ₁ {telemetry.theta1Deg.toFixed(1)}°  L₁ {telemetry.leftLenM.toFixed(2)} m
          </div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
          <div className="h-full w-px bg-slate-900/[0.08]" />
          <span
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold shadow-xs ring-1 ${
              equalTension
                ? 'bg-emerald-50 text-emerald-600 ring-emerald-200/80'
                : 'bg-white text-slate-600 ring-slate-200/90'
            }`}
          >
            {compareSign}
          </span>
        </div>

        <div className="flex flex-col items-end pl-4 text-right">
          <div className="text-[11px] font-semibold text-blue-700">右绳拉力 T₂</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.t2N.toFixed(1)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">N</span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            θ₂ {telemetry.theta2Deg.toFixed(1)}°  L₂ {telemetry.rightLenM.toFixed(2)} m
          </div>
        </div>
      </div>

      {/* Live T - d Curve */}
      <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span>拉力 T 随杆距 d 变化</span>
          <span>
            sinθ = d / L = {(config.spanM / config.ropeLengthM).toFixed(2)}
          </span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {[0.25, 0.5, 0.75, 1].map((f) => {
            const gy = padT + (1 - f) * plotH;
            return (
              <line
                key={f}
                x1={padL}
                y1={gy}
                x2={padL + plotW}
                y2={gy}
                stroke="rgba(15,23,42,0.06)"
                strokeWidth="1"
              />
            );
          })}

          <line
            x1={padL}
            y1={padT + plotH}
            x2={padL + plotW}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />

          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            {tMax} N
          </text>
          <text x={padL} y={padT + plotH + 14} fontSize="9" fill="#64748b">
            {dMin.toFixed(1)} m
          </text>
          <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#64748b">
            {dMax.toFixed(1)} m
          </text>

          {/* Slip-knot theoretical curve */}
          <path
            d={curvePath}
            fill="none"
            stroke="#059669"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity={isSlip ? 0.9 : 0.35}
          />

          {/* Vertical marker at current span d */}
          <line
            x1={liveX}
            y1={padT}
            x2={liveX}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth="1"
            strokeDasharray="2.5 2.5"
            opacity="0.35"
          />

          {/* Live tension points */}
          {isSlip ? (
            <>
              <circle cx={liveX} cy={liveY1} r={7} fill="#059669" opacity="0.2" />
              <circle
                cx={liveX}
                cy={liveY1}
                r={3.8}
                fill="#059669"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </>
          ) : (
            <>
              <circle
                cx={liveX}
                cy={liveY1}
                r={3.8}
                fill="#be123c"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <circle
                cx={liveX}
                cy={liveY2}
                r={3.8}
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </>
          )}
        </svg>
      </div>

      {/* Concise Core Law Card */}
      <div className="mb-3.5 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        {isSlip ? (
          <>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">活结几何关系</span>
              <span className="font-medium text-emerald-700">sinθ = d / L</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">张力与端高 h<sub>B</sub> 无关</span>
              <span className="font-semibold text-slate-900">
                T = mg / (2cosθ) = {telemetry.t1N.toFixed(1)} N
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">死结三力平衡</span>
              <span className="font-medium text-slate-600">T₁sinθ₁ = T₂sinθ₂</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">竖直平衡 T₁y + T₂y</span>
              <span className="font-semibold text-slate-900">
                {(telemetry.t1yN + telemetry.t2yN).toFixed(1)} N = G
              </span>
            </div>
          </>
        )}
      </div>

      {/* Quick Verification Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              knotMode: 'slip',
              spanM: 1.8,
              leftHeightM: 2.25,
              rightHeightM: 1.75,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          下移右环
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              knotMode: 'slip',
              spanM: 2.35,
              leftHeightM: 2.25,
              rightHeightM: 2.25,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          拉开杆距
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              knotMode: 'fixed',
              spanM: 1.8,
              leftHeightM: 2.35,
              rightHeightM: 1.75,
            })
          }
          className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          死结对比
        </button>
      </div>
    </div>
  );
};
