import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import {
  LinkedRodProjectileConfig,
  LinkedRodProjectileTelemetry,
  ROD_MAX_THETA_DEG,
  ROD_MIN_THETA_DEG,
} from '../types';

interface AnalysisSheetProps {
  config: LinkedRodProjectileConfig;
  telemetry: LinkedRodProjectileTelemetry;
  onDemoPreset: (patch: Partial<LinkedRodProjectileConfig>) => void;
  onClose: () => void;
}

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  config,
  telemetry,
  onDemoPreset,
  onClose,
}) => {
  const isRod = config.mode === 'rod';
  const { rod, incline } = telemetry;

  const svgW = 264;
  const svgH = 132;
  const padL = 34;
  const padR = 14;
  const padT = 12;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  // Mode 1 SVG: v1 / v2 = tan(theta) curve for theta in [15, 75]
  const rodCurvePath = useMemo(() => {
    const pts: string[] = [];
    const maxRatio = 4.0;
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const deg = ROD_MIN_THETA_DEG + (i / steps) * (ROD_MAX_THETA_DEG - ROD_MIN_THETA_DEG);
      const ratio = Math.tan((deg * Math.PI) / 180);
      const x = padL + (i / steps) * plotW;
      const y = padT + plotH - (Math.min(maxRatio, ratio) / maxRatio) * plotH;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [padL, padT, plotW, plotH]);

  const rodLiveX =
    padL +
    ((rod.thetaDeg - ROD_MIN_THETA_DEG) / (ROD_MAX_THETA_DEG - ROD_MIN_THETA_DEG)) * plotW;
  const rodLiveRatio = Math.tan(rod.thetaRad);
  const rodLiveY = padT + plotH - (Math.min(4.0, rodLiveRatio) / 4.0) * plotH;

  // Mode 2 SVG: constant impact angle alpha vs v0 (proving independence of v0!)
  const incAlphaY = padT + plotH - (incline.alphaLandDeg / 90) * plotH;
  const incThetaY = padT + plotH - (incline.thetaDeg / 90) * plotH;
  const incLiveX = padL + ((config.launchSpeedV0 - 2.0) / 6.0) * plotW;

  const equalSpeed = Math.abs(rod.v1 - rod.v2) < 0.05;
  const speedSign = equalSpeed ? '=' : rod.v1 > rod.v2 ? '>' : '<';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[360px] sm:w-[348px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">数据与规律</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {isRod ? '墙角轻杆关联速度' : '斜面平抛'}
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

      {isRod ? (
        <>
          {/* Symmetrical Velocity Comparison Card (v1 vs v2) */}
          <div className="relative mb-3 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
            <div className="flex flex-col items-start pr-4">
              <div className="text-[11px] font-semibold text-rose-700">端 A 速度 v₁</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                  {rod.v1.toFixed(2)}
                </span>
                <span className="text-[11px] font-medium text-slate-400">m/s</span>
              </div>
              <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
                y<sub>A</sub> {rod.yAM.toFixed(2)} m
              </div>
            </div>

            <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
              <div className="h-full w-px bg-slate-900/[0.08]" />
              <span
                className={`absolute flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold shadow-xs ring-1 ${
                  equalSpeed
                    ? 'bg-emerald-50 text-emerald-600 ring-emerald-200/80'
                    : 'bg-white text-slate-600 ring-slate-200/90'
                }`}
              >
                {speedSign}
              </span>
            </div>

            <div className="flex flex-col items-end pl-4 text-right">
              <div className="text-[11px] font-semibold text-blue-700">端 B 速度 v₂</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                  {rod.v2.toFixed(2)}
                </span>
                <span className="text-[11px] font-medium text-slate-400">m/s</span>
              </div>
              <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
                x<sub>B</sub> {rod.xBM.toFixed(2)} m
              </div>
            </div>
          </div>

          {/* Along-Rod Equality Verification */}
          <div className="mb-3 space-y-1.5 rounded-[18px] bg-white/58 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/80 tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-emerald-700">沿杆分量严格相等</span>
              <span className="font-semibold text-slate-900">v₁cosθ = v₂sinθ</span>
            </div>
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">v₁cos{rod.thetaDeg.toFixed(0)}°</span>
              <span className="font-semibold text-emerald-700">
                {rod.vRodA.toFixed(2)} m/s = {rod.vRodB.toFixed(2)} m/s
              </span>
            </div>
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">速度比 v₁ / v₂ = tanθ</span>
              <span className="font-semibold text-slate-900">{rodLiveRatio.toFixed(2)}</span>
            </div>
          </div>

          {/* Live v1/v2 - theta Curve */}
          <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>速度比 v₁ / v₂ 随倾角 θ 变化</span>
              <span>θ = {rod.thetaDeg.toFixed(1)}°</span>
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

              {/* Reference line v1/v2 = 1 at 45 deg */}
              <line
                x1={padL}
                y1={padT + plotH * 0.75}
                x2={padL + plotW}
                y2={padT + plotH * 0.75}
                stroke="#059669"
                strokeWidth="1"
                strokeDasharray="3 3"
                opacity="0.45"
              />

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
              <text x={padL - 5} y={padT + plotH * 0.75 + 3} textAnchor="end" fontSize="9" fill="#059669">
                1.0
              </text>
              <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
                4.0
              </text>
              <text x={padL} y={padT + plotH + 14} fontSize="9" fill="#64748b">
                15°
              </text>
              <text x={padL + plotW * 0.5} y={padT + plotH + 14} textAnchor="middle" fontSize="9" fill="#64748b">
                45°
              </text>
              <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#64748b">
                75°
              </text>

              <path
                d={rodCurvePath}
                fill="none"
                stroke="#be123c"
                strokeWidth="1.8"
                strokeLinecap="round"
              />

              <line
                x1={rodLiveX}
                y1={padT}
                x2={rodLiveX}
                y2={padT + plotH}
                stroke="#0f172a"
                strokeWidth="1"
                strokeDasharray="2.5 2.5"
                opacity="0.35"
              />

              <circle cx={rodLiveX} cy={rodLiveY} r={7} fill="#be123c" opacity="0.18" />
              <circle
                cx={rodLiveX}
                cy={rodLiveY}
                r={3.8}
                fill="#be123c"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </svg>
          </div>

          {/* Quick Angle Presets */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onDemoPreset({ rodThetaDeg: 37 })}
              className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              θ = 37°
            </button>
            <button
              type="button"
              onClick={() => onDemoPreset({ rodThetaDeg: 45 })}
              className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              45° 等速
            </button>
            <button
              type="button"
              onClick={() => onDemoPreset({ rodThetaDeg: 60 })}
              className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
            >
              θ = 60°
            </button>
          </div>
        </>
      ) : (
        <>
          {/* Symmetrical Angle Theorem Card: tan(alpha) = 2 tan(theta) */}
          <div className="relative mb-3 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
            <div className="flex flex-col items-start pr-4">
              <div className="text-[11px] font-semibold text-blue-700">斜面倾角 θ</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                  {incline.thetaDeg.toFixed(1)}
                </span>
                <span className="text-[12px] font-medium text-slate-400">°</span>
              </div>
              <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
                tanθ = {incline.tanTheta.toFixed(2)}
              </div>
            </div>

            <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
              <div className="h-full w-px bg-slate-900/[0.08]" />
              <span className="absolute flex h-6 px-1.5 items-center justify-center rounded-full bg-emerald-50 text-[10.5px] font-bold text-emerald-700 shadow-xs ring-1 ring-emerald-200/80">
                2×
              </span>
            </div>

            <div className="flex flex-col items-end pl-4 text-right">
              <div className="text-[11px] font-semibold text-rose-700">落点速度角 α</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                  {incline.alphaLandDeg.toFixed(1)}
                </span>
                <span className="text-[12px] font-medium text-slate-400">°</span>
              </div>
              <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
                tanα = {incline.tanAlphaLand.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Exact Kinematics Readings */}
          <div className="mb-3 space-y-1.5 rounded-[18px] bg-white/58 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/80 tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-emerald-700">速度偏角与初速无关</span>
              <span className="font-semibold text-slate-900">tanα = 2tanθ</span>
            </div>
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">飞行时间 t<sub>落</sub> = 2v₀tanθ / g</span>
              <span className="font-semibold text-slate-900">{incline.tLandS.toFixed(2)} s</span>
            </div>
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">水平射程 x / 竖直下落 y</span>
              <span className="font-semibold text-slate-900">
                {incline.xLandM.toFixed(2)} m / {incline.yLandM.toFixed(2)} m
              </span>
            </div>
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-slate-500">落点速率 v<sub>落</sub></span>
              <span className="font-semibold text-rose-700">{incline.vLand.toFixed(2)} m/s</span>
            </div>
          </div>

          {/* Live Invariance SVG Chart: alpha(v0) is strictly horizontal! */}
          <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>落点偏角 α 随初速度 v₀ 变化</span>
              <span>v₀ = {config.launchSpeedV0.toFixed(1)} m/s</span>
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
                0°
              </text>
              <text x={padL - 5} y={padT + plotH * 0.5 + 3} textAnchor="end" fontSize="9" fill="#64748b">
                45°
              </text>
              <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
                90°
              </text>
              <text x={padL} y={padT + plotH + 14} fontSize="9" fill="#64748b">
                2 m/s
              </text>
              <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#64748b">
                8 m/s
              </text>

              {/* Constant theta reference line */}
              <line
                x1={padL}
                y1={incThetaY}
                x2={padL + plotW}
                y2={incThetaY}
                stroke="#2563eb"
                strokeWidth="1.4"
                strokeDasharray="4 3"
              />

              {/* Strictly flat constant alpha line */}
              <line
                x1={padL}
                y1={incAlphaY}
                x2={padL + plotW}
                y2={incAlphaY}
                stroke="#be123c"
                strokeWidth="2.0"
              />

              <line
                x1={incLiveX}
                y1={padT}
                x2={incLiveX}
                y2={padT + plotH}
                stroke="#0f172a"
                strokeWidth="1"
                strokeDasharray="2.5 2.5"
                opacity="0.35"
              />

              <circle cx={incLiveX} cy={incAlphaY} r={7} fill="#be123c" opacity="0.18" />
              <circle
                cx={incLiveX}
                cy={incAlphaY}
                r={3.8}
                fill="#be123c"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <circle
                cx={incLiveX}
                cy={incThetaY}
                r={3.2}
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth="1.2"
              />
            </svg>
          </div>

          {/* Quick v0 Verification Presets */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onDemoPreset({ launchSpeedV0: 2.5 })}
              className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              v₀ 2.5 m/s
            </button>
            <button
              type="button"
              onClick={() => onDemoPreset({ launchSpeedV0: 4.0 })}
              className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              v₀ 4.0 m/s
            </button>
            <button
              type="button"
              onClick={() => onDemoPreset({ launchSpeedV0: 7.5 })}
              className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
            >
              v₀ 7.5 m/s
            </button>
          </div>
        </>
      )}
    </div>
  );
};
