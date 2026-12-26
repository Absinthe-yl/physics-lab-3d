import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { sampleRefractionCurve } from '../physics';
import {
  ANGLE_MAX_DEG,
  SemicircleRefractionConfig,
  SemicircleRefractionTelemetry,
} from '../types';

interface DataSheetProps {
  config: SemicircleRefractionConfig;
  telemetry: SemicircleRefractionTelemetry;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  onClose,
}) => {
  const { primary, red, violet, mode, dualColor, materialName } = telemetry;
  const isGlassToAir = mode === 'glass-to-air';

  // Dual-curve SVG: r - i (left axis 0°–90°, blue) and Fresnel R - i (right axis 0%–100%, rose)
  const svgW = 286;
  const svgH = 146;
  const padL = 30;
  const padR = 30;
  const padT = 16;
  const padB = 24;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const toX = (iDeg: number) =>
    padL + (Math.min(ANGLE_MAX_DEG, Math.max(0, iDeg)) / ANGLE_MAX_DEG) * plotW;
  const toYAngle = (rDeg: number) =>
    padT + plotH - (Math.min(90, Math.max(0, rDeg)) / 90) * plotH;
  const toYRefl = (refl: number) =>
    padT + plotH - Math.min(1, Math.max(0, refl)) * plotH;

  const samples = useMemo(
    () => sampleRefractionCurve(config.refractiveIndex, config.mode, 170),
    [config.refractiveIndex, config.mode]
  );

  const refrPath = useMemo(() => {
    const valid = samples.filter((p) => p.rDeg !== null);
    if (valid.length === 0) return '';
    const base = valid
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toX(pt.iDeg).toFixed(1)} ${toYAngle(pt.rDeg as number).toFixed(1)}`
      )
      .join(' ');
    // Extend cleanly to (C, 90°) in glass-to-air mode so curve meets critical line accurately
    if (isGlassToAir && primary.criticalAngleDeg <= ANGLE_MAX_DEG) {
      return `${base} L ${toX(primary.criticalAngleDeg).toFixed(1)} ${toYAngle(90).toFixed(1)}`;
    }
    return base;
  }, [samples, isGlassToAir, primary.criticalAngleDeg]);

  const reflPath = useMemo(() => {
    return samples
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toX(pt.iDeg).toFixed(1)} ${toYRefl(pt.reflectanceR).toFixed(1)}`
      )
      .join(' ');
  }, [samples]);

  const curX = toX(primary.incidentAngleDeg);
  const curReflY = toYRefl(primary.reflectanceR);
  const curRefrY = primary.refractedAngleDeg !== null ? toYAngle(primary.refractedAngleDeg) : null;
  const critX = toX(primary.criticalAngleDeg);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[366px] sm:w-[356px] max-h-[calc(100dvh-116px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">折射与全反射数据</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500 tabular-nums">
            {materialName} n = {config.refractiveIndex.toFixed(2)}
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

      {/* Primary Hero Metric: Critical Angle C */}
      <div className="mb-3 rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.92)] tabular-nums">
        <div className="flex items-baseline justify-between">
          <span className="text-[11.5px] font-semibold text-slate-500">临界角 C</span>
          <span className="text-[11.5px] font-medium text-slate-600">sin C = 1 / n</span>
        </div>

        <div className="mt-1.5 flex items-baseline justify-between">
          <div className="flex items-baseline gap-1">
            <span className="text-[32px] font-semibold leading-none tracking-tight text-rose-600">
              {primary.criticalAngleDeg.toFixed(1)}°
            </span>
            <span className="text-[11.5px] font-medium text-slate-500">
              arcsin(1 / {config.refractiveIndex.toFixed(2)})
            </span>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              primary.isTIR
                ? 'bg-rose-600 text-white'
                : isGlassToAir
                  ? 'bg-sky-600/12 text-sky-700'
                  : 'bg-slate-900/[0.07] text-slate-700'
            }`}
          >
            {primary.isTIR ? '全反射' : isGlassToAir ? '折射反射共存' : '光疏入光密'}
          </span>
        </div>

        {dualColor && (
          <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-900/[0.07] pt-2 text-[11.5px]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-violet-700">紫光 C紫</span>
              <span className="font-semibold text-slate-800">
                {violet.criticalAngleDeg.toFixed(1)}°
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-rose-600">红光 C红</span>
              <span className="font-semibold text-slate-800">
                {red.criticalAngleDeg.toFixed(1)}°
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Live Angles i, r, i' */}
      <div className="mb-3 grid grid-cols-3 divide-x divide-slate-900/[0.07] rounded-[18px] bg-white/62 px-3 py-2.5 ring-1 ring-white/80 tabular-nums">
        <div className="pr-2">
          <div className="text-[11px] font-medium text-slate-500">入射角 i</div>
          <div className="mt-0.5 text-[18px] font-semibold text-slate-900">
            {primary.incidentAngleDeg.toFixed(1)}°
          </div>
        </div>
        <div className="px-2.5">
          <div className="text-[11px] font-medium text-slate-500">折射角 r</div>
          <div
            className={`mt-0.5 text-[18px] font-semibold ${
              primary.isTIR ? 'text-rose-600' : 'text-sky-700'
            }`}
          >
            {primary.refractedAngleDeg !== null
              ? `${primary.refractedAngleDeg.toFixed(1)}°`
              : '全反射'}
          </div>
        </div>
        <div className="pl-2.5">
          <div className="text-[11px] font-medium text-slate-500">反射角 i&apos;</div>
          <div className="mt-0.5 text-[18px] font-semibold text-amber-600">
            {primary.reflectedAngleDeg.toFixed(1)}°
          </div>
        </div>
      </div>

      {/* Dual-Color Live Comparison when active */}
      {dualColor && (
        <div className="mb-3 space-y-1.5 rounded-[18px] bg-white/58 px-3.5 py-2.5 text-[11.5px] ring-1 ring-white/80 tabular-nums">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-violet-700">
              紫光 n紫 = {violet.n.toFixed(2)}
            </span>
            <span className="font-semibold text-slate-800">
              {violet.refractedAngleDeg !== null
                ? `r紫 = ${violet.refractedAngleDeg.toFixed(1)}°`
                : '已发生全反射'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-semibold text-rose-600">
              红光 n红 = {red.n.toFixed(2)}
            </span>
            <span className="font-semibold text-slate-800">
              {red.refractedAngleDeg !== null
                ? `r红 = ${red.refractedAngleDeg.toFixed(1)}°`
                : '已发生全反射'}
            </span>
          </div>
        </div>
      )}

      {/* Fresnel Energy Split Bar (Reflectance R & Transmittance T) */}
      <div className="mb-3 rounded-[18px] bg-white/60 px-3.5 py-2.5 ring-1 ring-white/80 tabular-nums">
        <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
          <span className="font-semibold text-rose-600">
            反射率 R = {(primary.reflectanceR * 100).toFixed(1)}%
          </span>
          <span className="font-semibold text-sky-700">
            透射率 T = {(primary.transmittanceT * 100).toFixed(1)}%
          </span>
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-900/[0.08]">
          <div
            className="h-full bg-rose-500 transition-all duration-100"
            style={{ width: `${(primary.reflectanceR * 100).toFixed(1)}%` }}
          />
          <div
            className="h-full bg-sky-500 transition-all duration-100"
            style={{ width: `${(primary.transmittanceT * 100).toFixed(1)}%` }}
          />
        </div>
      </div>

      {/* Crisp SVG r - i and R - i Curve Highlighting Critical Angle C */}
      <div className="rounded-[20px] bg-white/58 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums">
          <span className="font-semibold text-sky-700">折射角 r (左轴)</span>
          <span className="font-semibold text-rose-600">反射率 R (右轴)</span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {/* Horizontal reference grid */}
          {[0.5, 1].map((frac) => {
            const gy = padT + plotH * (1 - frac);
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
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(2,132,199,0.45)"
            strokeWidth="1.2"
          />
          <line
            x1={padL + plotW}
            y1={padT}
            x2={padL + plotW}
            y2={padT + plotH}
            stroke="rgba(225,29,72,0.45)"
            strokeWidth="1.2"
          />

          {/* Critical angle C vertical dashed marker (glass-to-air) */}
          {isGlassToAir && primary.criticalAngleDeg <= ANGLE_MAX_DEG && (
            <g>
              <line
                x1={critX}
                y1={padT}
                x2={critX}
                y2={padT + plotH}
                stroke="#e11d48"
                strokeWidth="1.2"
                strokeDasharray="3 2.5"
              />
              <text
                x={critX}
                y={padT - 4}
                textAnchor="middle"
                fontSize="9"
                fontWeight="600"
                fill="#e11d48"
              >
                C {primary.criticalAngleDeg.toFixed(1)}°
              </text>
            </g>
          )}

          {/* r - i curve (sky blue) */}
          {refrPath && (
            <path
              d={refrPath}
              fill="none"
              stroke="#0284c7"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* R - i curve (rose) */}
          <path
            d={reflPath}
            fill="none"
            stroke="#e11d48"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Current incident angle i vertical hair */}
          <line
            x1={curX}
            y1={padT}
            x2={curX}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.22)"
            strokeWidth="1"
          />

          {/* Live operating points */}
          {curRefrY !== null && (
            <circle cx={curX} cy={curRefrY} r="3.4" fill="#0284c7" stroke="#ffffff" strokeWidth="1.2" />
          )}
          <circle cx={curX} cy={curReflY} r="3.4" fill="#e11d48" stroke="#ffffff" strokeWidth="1.2" />

          {/* Left axis ticks (r in degrees) */}
          <text x={padL - 4} y={padT + plotH + 3} textAnchor="end" fontSize="8.5" fill="#0369a1">
            0°
          </text>
          <text x={padL - 4} y={padT + plotH / 2 + 3} textAnchor="end" fontSize="8.5" fill="#0369a1">
            45°
          </text>
          <text x={padL - 4} y={padT + 3} textAnchor="end" fontSize="8.5" fill="#0369a1">
            90°
          </text>

          {/* Right axis ticks (R in %) */}
          <text x={padL + plotW + 4} y={padT + plotH + 3} textAnchor="start" fontSize="8.5" fill="#be123c">
            0%
          </text>
          <text x={padL + plotW + 4} y={padT + plotH / 2 + 3} textAnchor="start" fontSize="8.5" fill="#be123c">
            50%
          </text>
          <text x={padL + plotW + 4} y={padT + 3} textAnchor="start" fontSize="8.5" fill="#be123c">
            100%
          </text>

          {/* Bottom axis ticks (incident angle i) */}
          {[0, 30, 60, 85].map((deg) => (
            <text
              key={deg}
              x={toX(deg)}
              y={padT + plotH + 15}
              textAnchor="middle"
              fontSize="8.5"
              fill="#64748b"
            >
              {deg}°
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
};
