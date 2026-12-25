import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { sampleIntensityProfile } from '../physics';
import {
  LightMode,
  NewtonsRingsConfig,
  NewtonsRingsTelemetry,
  OPTICAL_APERTURE_RADIUS_MM,
} from '../types';

interface DataSheetProps {
  config: NewtonsRingsConfig;
  telemetry: NewtonsRingsTelemetry;
  onChange: (patch: Partial<NewtonsRingsConfig>) => void;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  onChange,
  onClose,
}) => {
  const isWhite = config.lightMode === 'white';
  const [r1, r2, r3] = telemetry.darkRadiiMm;

  // SVG Radial Intensity Profile I(r) illustrating "内疏外密"
  const svgW = 280;
  const svgH = 128;
  const padL = 26;
  const padR = 10;
  const padT = 14;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const rMaxMm = OPTICAL_APERTURE_RADIUS_MM;

  const toX = (rMm: number) =>
    padL + (Math.min(rMaxMm, Math.max(0, rMm)) / rMaxMm) * plotW;
  const toY = (intensity: number) =>
    padT + plotH - Math.min(1, Math.max(0, intensity)) * plotH;

  const profile = useMemo(
    () => sampleIntensityProfile(config, rMaxMm, 240),
    [
      config.wavelengthNm,
      config.curvatureRadiusM,
      config.airGapNm,
      config.lightMode,
      config.refractiveIndex,
    ]
  );

  const curvePath = useMemo(() => {
    return profile
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toX(pt.rMm).toFixed(1)} ${toY(pt.intensity).toFixed(1)}`
      )
      .join(' ');
  }, [profile]);

  const areaPath = useMemo(() => {
    if (profile.length === 0) return '';
    return `${curvePath} L ${(padL + plotW).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  }, [curvePath, profile.length]);

  const strokeColor = isWhite ? '#334155' : telemetry.spectralHex;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[360px] sm:w-[352px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">干涉数据</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {isWhite ? '白光彩虹' : `${telemetry.spectralName} ${config.wavelengthNm} nm`}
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

      {/* Mode & Refractive Index Controls */}
      <div className="mb-3.5 grid grid-cols-2 gap-2">
        <div className="rounded-[16px] bg-white/58 p-1 ring-1 ring-white/80">
          <div className="grid grid-cols-2 gap-0.5 text-[11.5px] font-medium">
            {(
              [
                { id: 'monochromatic' as LightMode, label: '单色光' },
                { id: 'white' as LightMode, label: '白光彩虹' },
              ]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange({ lightMode: item.id })}
                className={`rounded-[12px] py-1.5 transition cursor-pointer ${
                  config.lightMode === item.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-[16px] bg-white/58 p-1 ring-1 ring-white/80">
          <div className="grid grid-cols-2 gap-0.5 text-[11.5px] font-medium">
            {[
              { n: 1.0, label: '空气 1.00' },
              { n: 1.33, label: '水 1.33' },
            ].map((item) => {
              const active = Math.abs(config.refractiveIndex - item.n) < 0.01;
              return (
                <button
                  key={item.n}
                  type="button"
                  onClick={() => onChange({ refractiveIndex: item.n })}
                  className={`rounded-[12px] py-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 1st / 2nd / 3rd Dark Ring Radii Card */}
      <div className="mb-3.5 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-semibold text-slate-700">暗环半径 r<sub>k</sub></span>
          <span className="font-medium text-slate-600">r<sub>k</sub> = √(kRλ / n)</span>
        </div>

        <div className="grid grid-cols-3 divide-x divide-slate-900/[0.07]">
          {[
            { k: 1, val: r1 },
            { k: 2, val: r2 },
            { k: 3, val: r3 },
          ].map((ring) => (
            <div key={ring.k} className="px-2 first:pl-0 last:pr-0">
              <div className="text-[11px] font-medium text-slate-500">
                第 {ring.k} 暗环 r<sub>{ring.k}</sub>
              </div>
              <div className="mt-1 flex items-baseline gap-0.5">
                <span className="text-[19px] font-semibold leading-none tracking-tight text-slate-900">
                  {ring.val.toFixed(2)}
                </span>
                <span className="text-[10.5px] font-medium text-slate-400">mm</span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.06] pt-2 text-[11.5px] text-slate-600">
          <span>
            环距 Δr<sub>12</sub> = {(r2 - r1).toFixed(2)} mm
          </span>
          <span>
            Δr<sub>23</sub> = {(r3 - r2).toFixed(2)} mm
          </span>
        </div>
      </div>

      {/* Live Radial Intensity Profile I(r) SVG Graph */}
      <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span className="font-medium text-slate-700">径向光强分布 I(r)</span>
          <span>内疏外密 空气膜 e₀ = {config.airGapNm} nm</span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          <defs>
            {isWhite ? (
              <linearGradient id="nr-white-grad" x1="0" y1="0" x2="1" y2="0">
                {profile
                  .filter((_, idx) => idx % 12 === 0)
                  .map((pt, idx, arr) => (
                    <stop
                      key={idx}
                      offset={`${(idx / Math.max(1, arr.length - 1)) * 100}%`}
                      stopColor={pt.hex}
                    />
                  ))}
              </linearGradient>
            ) : (
              <linearGradient id="nr-mono-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={telemetry.spectralHex} stopOpacity="0.32" />
                <stop offset="100%" stopColor={telemetry.spectralHex} stopOpacity="0.02" />
              </linearGradient>
            )}
          </defs>

          {/* Horizontal reference grid */}
          {[0.5, 1].map((v) => {
            const gy = toY(v);
            return (
              <line
                key={v}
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

          {/* Vertical markers at r1, r2, r3 when e0 = 0 */}
          {!isWhite &&
            config.airGapNm === 0 &&
            [
              { label: 'r₁', r: r1 },
              { label: 'r₂', r: r2 },
              { label: 'r₃', r: r3 },
            ].map((m) => {
              if (m.r > rMaxMm) return null;
              const mx = toX(m.r);
              return (
                <g key={m.label}>
                  <line
                    x1={mx}
                    y1={padT}
                    x2={mx}
                    y2={padT + plotH}
                    stroke="rgba(15,23,42,0.22)"
                    strokeWidth="1"
                    strokeDasharray="2.5 2.5"
                  />
                  <text
                    x={mx}
                    y={padT - 3}
                    textAnchor="middle"
                    fontSize="8.5"
                    fill="#475569"
                  >
                    {m.label}
                  </text>
                </g>
              );
            })}

          {/* Filled intensity area */}
          <path
            d={areaPath}
            fill={isWhite ? 'url(#nr-white-grad)' : 'url(#nr-mono-fill)'}
            opacity={isWhite ? 0.55 : 1}
          />

          {/* Exact I(r) curve */}
          <path
            d={curvePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Axis labels */}
          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            1
          </text>
          <text x={padL} y={padT + plotH + 14} fontSize="9" fill="#64748b">
            0
          </text>
          <text x={toX(1)} y={padT + plotH + 14} textAnchor="middle" fontSize="9" fill="#64748b">
            1
          </text>
          <text x={toX(2)} y={padT + plotH + 14} textAnchor="middle" fontSize="9" fill="#64748b">
            2
          </text>
          <text x={toX(3)} y={padT + plotH + 14} textAnchor="middle" fontSize="9" fill="#64748b">
            3 mm
          </text>
        </svg>
      </div>

      {/* Air-Gap & Optical Path Summary */}
      <div className="mb-3.5 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-900">光程差公式</span>
          <span className="font-medium text-slate-700">Δ = 2ne(r) + λ/2</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">中心光强状态</span>
          <span className="font-semibold text-slate-900">
            {telemetry.centerState}  I(0) = {(telemetry.centerIntensity * 100).toFixed(0)}%
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">空气膜抬升 e₀</span>
          <span className="font-medium text-slate-800">
            {config.airGapNm} nm  ({(config.airGapNm / 1000).toFixed(2)} μm)
          </span>
        </div>
      </div>

      {/* Quick Verification Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onChange({
              lightMode: 'monochromatic',
              wavelengthNm: 589,
              refractiveIndex: 1.0,
              airGapNm: 0,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          钠黄光
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({
              lightMode: 'monochromatic',
              wavelengthNm: 450,
              refractiveIndex: 1.33,
              airGapNm: 0,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          浸入水中
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({
              airGapNm: Math.round(config.wavelengthNm / (4 * config.refractiveIndex)),
            })
          }
          className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          中心变亮
        </button>
      </div>
    </div>
  );
};
