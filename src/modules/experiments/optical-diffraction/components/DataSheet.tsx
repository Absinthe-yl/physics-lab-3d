import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { sampleDiffractionProfile } from '../physics';
import {
  APERTURE_RANGES,
  OpticalDiffractionConfig,
  OpticalDiffractionTelemetry,
  SCREEN_DISTANCE_MAX_M,
  SCREEN_DISTANCE_MIN_M,
} from '../types';

interface DataSheetProps {
  config: OpticalDiffractionConfig;
  telemetry: OpticalDiffractionTelemetry;
  onChange: (patch: Partial<OpticalDiffractionConfig>) => void;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  onChange,
  onClose,
}) => {
  const apertureRange = APERTURE_RANGES[config.mode];
  const halfSpanMm = telemetry.screenHalfSpanMm;

  // SVG 1D Intensity Profile I(x) across [-halfSpanMm, +halfSpanMm]
  const svgW = 284;
  const svgH = 132;
  const padL = 24;
  const padR = 10;
  const padT = 16;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const toX = (xMm: number) =>
    padL + ((xMm + halfSpanMm) / (2 * halfSpanMm)) * plotW;
  const toY = (intensity: number) =>
    padT + plotH - Math.min(1, Math.max(0, intensity)) * plotH;

  const profile = useMemo(
    () => sampleDiffractionProfile(config, 280),
    [config.mode, config.wavelengthNm, config.apertureMm, config.screenDistanceM]
  );

  const curvePath = useMemo(() => {
    return profile
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toX(pt.xMm).toFixed(1)} ${toY(pt.intensity).toFixed(1)}`
      )
      .join(' ');
  }, [profile, halfSpanMm]);

  const areaPath = useMemo(() => {
    if (profile.length === 0) return '';
    return `${curvePath} L ${(padL + plotW).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  }, [curvePath, profile.length]);

  const modeTitle =
    config.mode === 'slit'
      ? '单缝衍射'
      : config.mode === 'pinhole'
        ? '圆孔艾里斑'
        : '圆盘泊松亮斑';

  // Characteristic half-width marker on SVG curve
  const primaryHalfMm =
    config.mode === 'slit'
      ? telemetry.centralFringeWidthMm / 2
      : config.mode === 'pinhole'
        ? telemetry.airyRadiusMm
        : telemetry.discShadowRadiusMm;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[364px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">衍射数据</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {modeTitle} {telemetry.spectralName} {config.wavelengthNm} nm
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

      {/* Primary Feature Readout Card */}
      <div className="mb-3.5 rounded-[20px] bg-white/66 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.92)] tabular-nums">
        {config.mode === 'slit' && (
          <>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700">中央亮纹宽 Δx₀</span>
              <span className="font-medium text-slate-600">Δx₀ = 2Lλ / d</span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-[28px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.centralFringeWidthMm.toFixed(2)}
              </span>
              <span className="text-[12px] font-medium text-slate-500">mm</span>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.06] pt-2 text-[11.5px] text-slate-600">
              <span>次级亮纹宽 Δx = {telemetry.secondaryFringeWidthMm.toFixed(2)} mm</span>
              <span className="font-semibold text-slate-800">Δx₀ = 2Δx</span>
            </div>
          </>
        )}

        {config.mode === 'pinhole' && (
          <>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700">艾里斑半径 r₁</span>
              <span className="font-medium text-slate-600">r₁ = 1.22Lλ / d</span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-[28px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.airyRadiusMm.toFixed(2)}
              </span>
              <span className="text-[12px] font-medium text-slate-500">mm</span>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.06] pt-2 text-[11.5px] text-slate-600">
              <span>艾里斑直径 2r₁ = {(telemetry.airyRadiusMm * 2).toFixed(2)} mm</span>
              <span className="font-medium text-slate-700">u₁ = 3.832</span>
            </div>
          </>
        )}

        {config.mode === 'disc' && (
          <>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700">泊松亮斑半径 r₀</span>
              <span className="font-medium text-slate-600">r₀ = 0.77Lλ / d</span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-[28px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.poissonSpotRadiusMm.toFixed(2)}
              </span>
              <span className="text-[12px] font-medium text-slate-500">mm</span>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.06] pt-2 text-[11.5px] text-slate-600">
              <span>几何阴影半径 R = {telemetry.discShadowRadiusMm.toFixed(2)} mm</span>
              <span className="font-semibold text-slate-800">影心亮斑</span>
            </div>
          </>
        )}
      </div>

      {/* Live 1D Intensity Distribution I(x) SVG Curve */}
      <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span className="font-medium text-slate-700">相对光强分布 I(x)</span>
          <span>
            {config.mode === 'slit'
              ? 'I = I₀ (sinβ / β)²'
              : config.mode === 'pinhole'
                ? 'I = I₀ [2J₁(u) / u]²'
                : '影心相长干涉'}
          </span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          <defs>
            <linearGradient id="diff-intensity-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={telemetry.spectralHex} stopOpacity="0.34" />
              <stop offset="100%" stopColor={telemetry.spectralHex} stopOpacity="0.02" />
            </linearGradient>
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

          {/* Center x=0 axis */}
          <line
            x1={toX(0)}
            y1={padT}
            x2={toX(0)}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.16)"
            strokeWidth="1"
            strokeDasharray="2.5 2.5"
          />

          {/* Characteristic boundary markers (±Δx₀/2, ±r₁, or ±R_shadow) */}
          {primaryHalfMm > 0.3 && primaryHalfMm < halfSpanMm * 0.94 && (
            <>
              <line
                x1={toX(-primaryHalfMm)}
                y1={padT}
                x2={toX(-primaryHalfMm)}
                y2={padT + plotH}
                stroke="rgba(15,23,42,0.22)"
                strokeWidth="1"
                strokeDasharray="2 2.5"
              />
              <line
                x1={toX(primaryHalfMm)}
                y1={padT}
                x2={toX(primaryHalfMm)}
                y2={padT + plotH}
                stroke="rgba(15,23,42,0.22)"
                strokeWidth="1"
                strokeDasharray="2 2.5"
              />
              <text
                x={toX(primaryHalfMm)}
                y={padT - 4}
                textAnchor="middle"
                fontSize="8.5"
                fill="#475569"
              >
                {config.mode === 'slit' ? '+Δx₀/2' : config.mode === 'pinhole' ? '+r₁' : '+R'}
              </text>
            </>
          )}

          {/* Baseline & Y axis */}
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

          {/* Filled area & exact I(x) curve */}
          <path d={areaPath} fill="url(#diff-intensity-fill)" />
          <path
            d={curvePath}
            fill="none"
            stroke={telemetry.spectralHex}
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Axis ticks */}
          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            I₀
          </text>
          <text x={padL} y={padT + plotH + 14} textAnchor="start" fontSize="9" fill="#64748b">
            -{halfSpanMm}
          </text>
          <text x={toX(0)} y={padT + plotH + 14} textAnchor="middle" fontSize="9" fill="#64748b">
            0
          </text>
          <text
            x={padL + plotW}
            y={padT + plotH + 14}
            textAnchor="end"
            fontSize="9"
            fill="#64748b"
          >
            +{halfSpanMm} mm
          </text>
        </svg>
      </div>

      {/* Live Parameter Readouts + Screen Distance L Fine Slider */}
      <div className="mb-3.5 space-y-2 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">波长 λ</span>
          <span className="font-semibold text-slate-900">
            {config.wavelengthNm} nm ({telemetry.spectralName})
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">{apertureRange.label}</span>
          <span className="font-semibold text-slate-900">
            {config.apertureMm.toFixed(2)} mm
          </span>
        </div>
        <div className="pt-0.5">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-slate-500">屏距 L（可拖拽导轨滑块）</span>
            <span className="font-semibold text-slate-900">
              {config.screenDistanceM.toFixed(2)} m
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={SCREEN_DISTANCE_MIN_M}
            max={SCREEN_DISTANCE_MAX_M}
            step={0.01}
            value={config.screenDistanceM}
            onChange={(e) => onChange({ screenDistanceM: parseFloat(e.target.value) })}
            aria-label="屏距"
          />
        </div>
      </div>

      {/* Quick Verification Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onChange({
              mode: 'slit',
              wavelengthNm: 633,
              apertureMm: 0.12,
              screenDistanceM: 1.2,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          红光细缝
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({
              mode: 'pinhole',
              wavelengthNm: 532,
              apertureMm: 0.25,
              screenDistanceM: 1.0,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          绿光艾里斑
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({
              mode: 'disc',
              wavelengthNm: 633,
              apertureMm: 0.6,
              screenDistanceM: 1.0,
            })
          }
          className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          泊松亮斑
        </button>
      </div>
    </div>
  );
};
