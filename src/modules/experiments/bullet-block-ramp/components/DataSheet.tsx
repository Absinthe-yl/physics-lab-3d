import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { BulletBlockRampConfig, BulletBlockRampTelemetry } from '../types';

interface DataSheetProps {
  config: BulletBlockRampConfig;
  telemetry: BulletBlockRampTelemetry;
  onDemoPreset: (patch: Partial<BulletBlockRampConfig>) => void;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  onDemoPreset,
  onClose,
}) => {
  const isBullet = telemetry.mode === 'bullet';
  const sameSpeed = Math.abs(telemetry.v1x - telemetry.v2) < 0.08;
  const cmpSign = sameSpeed ? '=' : telemetry.v1x > telemetry.v2 ? '>' : '<';

  // Energy bar percentages
  const eTot = Math.max(1e-6, telemetry.eTotal);
  const pctEk1 = Math.max(0, Math.min(100, (telemetry.ek1 / eTot) * 100));
  const pctEk2 = Math.max(0, Math.min(100, (telemetry.ek2 / eTot) * 100));
  const thirdEnergy = isBullet ? telemetry.qHeat : telemetry.ep;
  const pctThird = Math.max(0, Math.min(100, (thirdEnergy / eTot) * 100));

  // Momentum bar (p1 + p2 = p0, handling negative p1 on rebound)
  const p0 = Math.max(1e-6, telemetry.p0);
  const p1Share = Math.max(0, Math.min(100, (telemetry.p1 / p0) * 100));
  const p2Share = Math.max(0, Math.min(100, (telemetry.p2 / p0) * 100));

  // Live v - t SVG graph
  const svgW = 272;
  const svgH = 132;
  const padL = 34;
  const padR = 12;
  const padT = 12;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const { vMin, vMax, pathV1, pathV2 } = useMemo(() => {
    let minV = 0;
    let maxV = 1;
    for (const pt of telemetry.curveSamples) {
      if (pt.v1x < minV) minV = pt.v1x;
      if (pt.v2 < minV) minV = pt.v2;
      if (pt.v1x > maxV) maxV = pt.v1x;
      if (pt.v2 > maxV) maxV = pt.v2;
    }
    const pad = (maxV - minV) * 0.12;
    const lo = minV < -0.05 ? Math.floor(minV - pad) : 0;
    const hi = Math.ceil(maxV + pad);
    const spanV = Math.max(1, hi - lo);
    const dur = Math.max(0.01, telemetry.duration);

    const toX = (tVal: number) => padL + (tVal / dur) * plotW;
    const toY = (vVal: number) => padT + plotH - ((vVal - lo) / spanV) * plotH;

    const p1 = telemetry.curveSamples
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.v1x).toFixed(1)}`)
      .join(' ');
    const p2 = telemetry.curveSamples
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.v2).toFixed(1)}`)
      .join(' ');

    return { vMin: lo, vMax: hi, pathV1: p1, pathV2: p2 };
  }, [telemetry.curveSamples, telemetry.duration, plotW, plotH]);

  const toX = (tVal: number) => padL + (tVal / Math.max(0.01, telemetry.duration)) * plotW;
  const toY = (vVal: number) =>
    padT + plotH - ((vVal - vMin) / Math.max(1, vMax - vMin)) * plotH;

  const zeroY = toY(0);
  const vComY = toY(telemetry.vCommon);
  const liveX = toX(telemetry.time);
  const liveY1 = toY(telemetry.v1x);
  const liveY2 = toY(telemetry.v2);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[366px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">动量与能量</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {telemetry.phaseLabel}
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

      {/* Symmetrical Velocity Readout (v1 vs v2) */}
      <div className="relative mb-3 grid grid-cols-2 rounded-[20px] bg-white/66 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="flex flex-col items-start pr-4">
          <div className="text-[11px] font-semibold text-rose-700">
            {isBullet ? '子弹速度 v₁' : '滑块水平速度 v₁x'}
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.v1x.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">m/s</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            {isBullet
              ? `相对位移 ${telemetry.xRel.toFixed(2)} m`
              : `竖直 v₁y ${telemetry.v1y.toFixed(2)} m/s`}
          </div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
          <div className="h-full w-px bg-slate-900/[0.08]" />
          <span
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold shadow-xs ring-1 ${
              sameSpeed
                ? 'bg-emerald-50 text-emerald-600 ring-emerald-200/80'
                : 'bg-white text-slate-600 ring-slate-200/90'
            }`}
          >
            {cmpSign}
          </span>
        </div>

        <div className="flex flex-col items-end pl-4 text-right">
          <div className="text-[11px] font-semibold text-blue-700">
            {isBullet ? '木块速度 v₂' : '曲面槽速度 v₂'}
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.v2.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">m/s</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            共速参考 {telemetry.vCommon.toFixed(2)} m/s
          </div>
        </div>
      </div>

      {/* Momentum Conservation Bar */}
      <div className="mb-3 rounded-[18px] bg-white/58 px-3.5 py-2.5 ring-1 ring-white/80 tabular-nums">
        <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
          <span className="font-semibold text-slate-800">水平总动量守恒</span>
          <span className="font-semibold text-slate-900">
            p<sub>总</sub> = {telemetry.pTotal.toFixed(2)} kg m/s
          </span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-900/[0.07]">
          <div
            className="h-full bg-rose-500 transition-[width] duration-75"
            style={{ width: `${p1Share}%` }}
          />
          <div
            className="h-full bg-blue-500 transition-[width] duration-75"
            style={{ width: `${Math.min(100 - p1Share, p2Share)}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span className="text-rose-700">p₁ = {telemetry.p1.toFixed(2)}</span>
          <span className="text-blue-700">p₂ = {telemetry.p2.toFixed(2)}</span>
          <span>初动量 p₀ = {telemetry.p0.toFixed(2)}</span>
        </div>
      </div>

      {/* Energy Conversion Bar */}
      <div className="mb-3 rounded-[18px] bg-white/58 px-3.5 py-2.5 ring-1 ring-white/80 tabular-nums">
        <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
          <span className="font-semibold text-slate-800">
            {isBullet ? '机械能转化与生热' : '系统机械能守恒'}
          </span>
          <span className="font-semibold text-slate-900">
            E<sub>0</sub> = {telemetry.eTotal.toFixed(2)} J
          </span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-900/[0.07]">
          <div
            className="h-full bg-rose-500 transition-[width] duration-75"
            style={{ width: `${pctEk1}%` }}
          />
          <div
            className="h-full bg-blue-500 transition-[width] duration-75"
            style={{ width: `${pctEk2}%` }}
          />
          <div
            className={`h-full transition-[width] duration-75 ${
              isBullet ? 'bg-amber-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${pctThird}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span className="text-rose-700">E<sub>k1</sub> {telemetry.ek1.toFixed(2)} J</span>
          <span className="text-blue-700">E<sub>k2</sub> {telemetry.ek2.toFixed(2)} J</span>
          <span className={isBullet ? 'font-semibold text-amber-700' : 'font-semibold text-emerald-700'}>
            {isBullet
              ? `Q ${telemetry.qHeat.toFixed(2)} J`
              : `Eₚ ${telemetry.ep.toFixed(2)} J`}
          </span>
        </div>
      </div>

      {/* Live v - t Graph */}
      <div className="mb-3 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span>水平速度 v - t 图像</span>
          <span>
            {isBullet
              ? telemetry.outcome === 'embed'
                ? `x需 ${telemetry.xNeed.toFixed(2)} m ≤ d`
                : `x需 ${telemetry.xNeed.toFixed(2)} m > d`
              : `h最高 ${telemetry.hMaxM.toFixed(2)} m`}
          </span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {/* Horizontal zero line */}
          <line
            x1={padL}
            y1={zeroY}
            x2={padL + plotW}
            y2={zeroY}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />
          {/* Y axis */}
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />

          {/* v_common dashed line */}
          <line
            x1={padL}
            y1={vComY}
            x2={padL + plotW}
            y2={vComY}
            stroke="#059669"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.65"
          />
          <text
            x={padL + plotW - 2}
            y={vComY - 3}
            textAnchor="end"
            fontSize="8.5"
            fill="#059669"
            fontWeight="600"
          >
            v共 {telemetry.vCommon.toFixed(1)}
          </text>

          {/* Axis labels */}
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            {vMax}
          </text>
          <text x={padL - 5} y={zeroY + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          {vMin < 0 && (
            <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9" fill="#64748b">
              {vMin}
            </text>
          )}
          <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#64748b">
            {telemetry.duration.toFixed(2)} s
          </text>

          {/* v1x(t) & v2(t) curves */}
          <path
            d={pathV1}
            fill="none"
            stroke="#e11d48"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={pathV2}
            fill="none"
            stroke="#2563eb"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Playhead vertical marker */}
          <line
            x1={liveX}
            y1={padT}
            x2={liveX}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth="1"
            strokeDasharray="2.5 2.5"
            opacity="0.38"
          />

          <circle
            cx={liveX}
            cy={liveY1}
            r={3.8}
            fill="#e11d48"
            stroke="#ffffff"
            strokeWidth="1.4"
          />
          <circle
            cx={liveX}
            cy={liveY2}
            r={3.8}
            fill="#2563eb"
            stroke="#ffffff"
            strokeWidth="1.4"
          />
        </svg>
      </div>

      {/* Quick Verification Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        {isBullet ? (
          <>
            <button
              type="button"
              onClick={() =>
                onDemoPreset({
                  bulletMassKg: 0.2,
                  blockMassKg: 0.8,
                  bulletV0: 10,
                  blockLengthM: 0.6,
                  frictionN: 16,
                })
              }
              className={`rounded-full py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                config.frictionN === 16 && config.bulletV0 === 10
                  ? 'bg-slate-900 text-white'
                  : 'bg-white/78 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
              }`}
            >
              嵌入共速
            </button>
            <button
              type="button"
              onClick={() =>
                onDemoPreset({
                  bulletMassKg: 0.2,
                  blockMassKg: 0.8,
                  bulletV0: 10,
                  blockLengthM: 0.6,
                  frictionN: 10,
                })
              }
              className={`rounded-full py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                config.frictionN === 10
                  ? 'bg-slate-900 text-white'
                  : 'bg-white/78 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
              }`}
            >
              击穿木块
            </button>
            <button
              type="button"
              onClick={() =>
                onDemoPreset({
                  bulletMassKg: 0.4,
                  blockMassKg: 0.4,
                  bulletV0: 10,
                  blockLengthM: 0.8,
                  frictionN: 16,
                })
              }
              className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              等质碰撞
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() =>
                onDemoPreset({
                  bulletMassKg: 0.2,
                  blockMassKg: 0.8,
                  rampV0: 4.0,
                  rampRadiusM: 0.8,
                })
              }
              className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              轻块反弹
            </button>
            <button
              type="button"
              onClick={() =>
                onDemoPreset({
                  bulletMassKg: 0.5,
                  blockMassKg: 0.5,
                  rampV0: 4.0,
                  rampRadiusM: 0.8,
                })
              }
              className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
            >
              等质交换
            </button>
            <button
              type="button"
              onClick={() =>
                onDemoPreset({
                  bulletMassKg: 0.2,
                  blockMassKg: 0.8,
                  rampV0: 5.0,
                  rampRadiusM: 0.7,
                })
              }
              className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
            >
              冲出顶端
            </button>
          </>
        )}
      </div>
    </div>
  );
};
