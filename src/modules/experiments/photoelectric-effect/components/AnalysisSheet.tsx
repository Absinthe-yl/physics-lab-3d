import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { computePhotocurrentUa, H_EV_PER_14HZ } from '../physics';
import {
  CATHODE_METALS,
  getCathodeMetal,
  MAX_CURRENT_UA,
  MAX_VOLTAGE_V,
  MIN_VOLTAGE_V,
  PhotoelectricConfig,
  PhotoelectricTelemetry,
} from '../types';

interface AnalysisSheetProps {
  config: PhotoelectricConfig;
  telemetry: PhotoelectricTelemetry;
  onDemoPreset: (patch: Partial<PhotoelectricConfig>) => void;
  onClose: () => void;
}

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  config,
  telemetry,
  onDemoPreset,
  onClose,
}) => {
  const [chartTab, setChartTab] = useState<'iu' | 'ek'>('iu');
  const metal = getCathodeMetal(config.metalId);

  // Shared SVG geometry
  const svgW = 286;
  const svgH = 152;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  // --- Tab 1: I - U Curve ---
  const uMin = MIN_VOLTAGE_V;
  const uMax = MAX_VOLTAGE_V;
  const iMax = MAX_CURRENT_UA + 4;

  const toUX = (u: number) =>
    padL + ((Math.max(uMin, Math.min(uMax, u)) - uMin) / (uMax - uMin)) * plotW;
  const toIY = (iUa: number) =>
    padT + plotH - (Math.max(0, Math.min(iMax, iUa)) / iMax) * plotH;

  const iuCurvePath = useMemo(() => {
    const pts: string[] = [];
    const steps = 96;
    for (let s = 0; s <= steps; s++) {
      const u = uMin + (s / steps) * (uMax - uMin);
      const iVal = computePhotocurrentUa(
        u,
        telemetry.maxKineticEv,
        config.intensity,
        config.lampOn
      );
      pts.push(`${s === 0 ? 'M' : 'L'} ${toUX(u).toFixed(1)} ${toIY(iVal).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [telemetry.maxKineticEv, config.intensity, config.lampOn]);

  // Reference curve at 100% intensity (same lambda -> same U_c, higher I_m)
  const iuRefPath = useMemo(() => {
    if (!telemetry.isEmitting || config.intensity >= 0.96) return '';
    const pts: string[] = [];
    const steps = 80;
    for (let s = 0; s <= steps; s++) {
      const u = uMin + (s / steps) * (uMax - uMin);
      const iVal = computePhotocurrentUa(u, telemetry.maxKineticEv, 1.0, true);
      pts.push(`${s === 0 ? 'M' : 'L'} ${toUX(u).toFixed(1)} ${toIY(iVal).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [telemetry.isEmitting, telemetry.maxKineticEv, config.intensity]);

  // --- Tab 2: E_km - nu Einstein Line ---
  const nuMax = 13.0; // 10^14 Hz (covers 250 nm = 12.0 x 10^14 Hz)
  const ekMin = -3.8; // shows -W0 intercept clearly
  const ekMax = 3.6;

  const toNuX = (nu: number) =>
    padL + (Math.max(0, Math.min(nuMax, nu)) / nuMax) * plotW;
  const toEkY = (ek: number) =>
    padT + plotH - ((Math.max(ekMin, Math.min(ekMax, ek)) - ekMin) / (ekMax - ekMin)) * plotH;

  const zeroEkY = toEkY(0);
  const zeroUX = toUX(0);

  const liveIUx = toUX(config.voltageV);
  const liveIUy = toIY(telemetry.currentUa);
  const stopX = toUX(-telemetry.stoppingVoltageV);

  const liveNuX = toNuX(telemetry.frequency14Hz);
  const liveEkY = toEkY(telemetry.maxKineticEv);
  const activeCutoffX = toNuX(telemetry.cutoffFreq14Hz);
  const activeInterceptY = toEkY(-telemetry.workFunctionEv);

  // Compute upper-right endpoint of active Einstein line inside plot box
  const activeTopNu = Math.min(
    nuMax,
    (ekMax + telemetry.workFunctionEv) / H_EV_PER_14HZ
  );
  const activeTopEk = H_EV_PER_14HZ * activeTopNu - telemetry.workFunctionEv;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[364px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">数据与规律</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            阴极 {metal.name} {metal.symbol}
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

      {/* Symmetrical Live Readout Card */}
      <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="flex flex-col items-start pr-3">
          <div className="text-[11px] font-semibold text-sky-700">光电流 I</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.currentUa.toFixed(1)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">μA</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            饱和 I<sub>m</sub> {telemetry.saturationCurrentUa.toFixed(1)} μA
          </div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px -translate-x-1/2 bg-slate-900/[0.08]" />

        <div className="flex flex-col items-end pl-3 text-right">
          <div className="text-[11px] font-semibold text-rose-700">遏止电压 U<sub>c</sub></div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.stoppingVoltageV.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">V</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            E<sub>km</sub> {telemetry.maxKineticEv.toFixed(2)} eV
          </div>
        </div>
      </div>

      {/* Dual Chart Tabs */}
      <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex rounded-full bg-slate-900/[0.06] p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setChartTab('iu')}
              className={`rounded-full px-2.5 py-0.5 transition cursor-pointer ${
                chartTab === 'iu'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              I - U 曲线
            </button>
            <button
              type="button"
              onClick={() => setChartTab('ek')}
              className={`rounded-full px-2.5 py-0.5 transition cursor-pointer ${
                chartTab === 'ek'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              E<sub>km</sub> - ν 直线
            </button>
          </div>
          <span className="text-[10.5px] font-medium text-slate-500 tabular-nums">
            {chartTab === 'iu'
              ? `U ${config.voltageV >= 0 ? '+' : ''}${config.voltageV.toFixed(2)} V`
              : `ν ${telemetry.frequency14Hz.toFixed(2)} ×10¹⁴ Hz`}
          </span>
        </div>

        {chartTab === 'iu' ? (
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
            {/* Horizontal grid */}
            {[20, 40, 60].map((v) => (
              <line
                key={v}
                x1={padL}
                y1={toIY(v)}
                x2={padL + plotW}
                y2={toIY(v)}
                stroke="rgba(15,23,42,0.06)"
                strokeWidth="1"
              />
            ))}

            {/* Axes: U axis at bottom, I axis at U = 0 */}
            <line
              x1={padL}
              y1={padT + plotH}
              x2={padL + plotW}
              y2={padT + plotH}
              stroke="rgba(15,23,42,0.32)"
              strokeWidth="1.2"
            />
            <line
              x1={zeroUX}
              y1={padT}
              x2={zeroUX}
              y2={padT + plotH}
              stroke="rgba(15,23,42,0.32)"
              strokeWidth="1.2"
            />

            {/* Axis labels */}
            <text x={zeroUX + 4} y={padT + 6} fontSize="9" fill="#475569" fontWeight="600">
              I (μA)
            </text>
            <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#475569">
              +4 V
            </text>
            <text x={padL} y={padT + plotH + 14} fontSize="9" fill="#475569">
              -4 V
            </text>
            <text x={zeroUX} y={padT + plotH + 14} textAnchor="middle" fontSize="9" fill="#475569">
              0
            </text>
            <text x={padL - 5} y={toIY(60) + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
              60
            </text>

            {/* Max intensity reference curve (dashed) */}
            {iuRefPath && (
              <path
                d={iuRefPath}
                fill="none"
                stroke="#94a3b8"
                strokeWidth="1.2"
                strokeDasharray="3 3"
                opacity="0.7"
              />
            )}

            {/* Live I - U Curve */}
            <path
              d={iuCurvePath}
              fill="none"
              stroke={telemetry.isEmitting ? telemetry.spectralHex : '#94a3b8'}
              strokeWidth="2.1"
              strokeLinecap="round"
            />

            {/* Stopping voltage -U_c marker */}
            {telemetry.isEmitting && telemetry.stoppingVoltageV <= 4.0 && (
              <>
                <line
                  x1={stopX}
                  y1={padT + plotH - 5}
                  x2={stopX}
                  y2={padT + plotH + 3}
                  stroke="#e11d48"
                  strokeWidth="1.5"
                />
                <text
                  x={stopX}
                  y={padT + plotH - 9}
                  textAnchor="middle"
                  fontSize="8.5"
                  fill="#be123c"
                  fontWeight="600"
                >
                  -U_c
                </text>
              </>
            )}

            {/* Live operating point */}
            <line
              x1={liveIUx}
              y1={padT}
              x2={liveIUx}
              y2={padT + plotH}
              stroke="#0f172a"
              strokeWidth="0.9"
              strokeDasharray="2.5 2.5"
              opacity="0.3"
            />
            <circle cx={liveIUx} cy={liveIUy} r={6.5} fill="#0284c7" opacity="0.2" />
            <circle
              cx={liveIUx}
              cy={liveIUy}
              r={3.6}
              fill="#0284c7"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          </svg>
        ) : (
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
            {/* Horizontal axis E_km = 0 */}
            <line
              x1={padL}
              y1={zeroEkY}
              x2={padL + plotW}
              y2={zeroEkY}
              stroke="rgba(15,23,42,0.34)"
              strokeWidth="1.2"
            />
            {/* Vertical axis nu = 0 */}
            <line
              x1={padL}
              y1={padT}
              x2={padL}
              y2={padT + plotH}
              stroke="rgba(15,23,42,0.34)"
              strokeWidth="1.2"
            />

            {/* Axis ticks & labels */}
            <text x={padL + 4} y={padT + 5} fontSize="8.5" fill="#475569" fontWeight="600">
              E_km (eV)
            </text>
            <text x={padL + plotW} y={zeroEkY + 11} textAnchor="end" fontSize="8.5" fill="#475569">
              ν (10¹⁴Hz)
            </text>
            <text x={padL - 5} y={zeroEkY + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
              0
            </text>
            <text x={padL - 5} y={toEkY(3) + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
              3
            </text>
            <text x={padL - 5} y={toEkY(-3) + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
              -3
            </text>

            {/* Other metals faint parallel lines (same slope h) */}
            {CATHODE_METALS.filter((m) => m.id !== config.metalId).map((m) => {
              const nu0 = m.workFunctionEv / H_EV_PER_14HZ;
              const topNu = Math.min(nuMax, (ekMax + m.workFunctionEv) / H_EV_PER_14HZ);
              const topEk = H_EV_PER_14HZ * topNu - m.workFunctionEv;
              return (
                <line
                  key={m.id}
                  x1={toNuX(nu0)}
                  y1={zeroEkY}
                  x2={toNuX(topNu)}
                  y2={toEkY(topEk)}
                  stroke="#94a3b8"
                  strokeWidth="1"
                  opacity="0.38"
                />
              );
            })}

            {/* Dashed extension down to -W0 intercept */}
            <line
              x1={padL}
              y1={activeInterceptY}
              x2={activeCutoffX}
              y2={zeroEkY}
              stroke="#0f172a"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity="0.48"
            />
            <text
              x={padL + 4}
              y={activeInterceptY + 3}
              fontSize="8.5"
              fill="#64748b"
              fontWeight="600"
            >
              -W₀
            </text>

            {/* Active metal Einstein solid line (slope = h) */}
            <line
              x1={activeCutoffX}
              y1={zeroEkY}
              x2={toNuX(activeTopNu)}
              y2={toEkY(activeTopEk)}
              stroke="#0284c7"
              strokeWidth="2.1"
              strokeLinecap="round"
            />

            {/* Cutoff frequency nu_0 marker */}
            <circle cx={activeCutoffX} cy={zeroEkY} r={2.6} fill="#be123c" />
            <text
              x={activeCutoffX}
              y={zeroEkY + 12}
              textAnchor="middle"
              fontSize="8.5"
              fill="#be123c"
              fontWeight="600"
            >
              ν₀
            </text>

            {/* Slope label */}
            <text
              x={toNuX(activeTopNu) - 24}
              y={toEkY(activeTopEk) + 14}
              fontSize="8.5"
              fill="#0369a1"
              fontWeight="600"
            >
              斜率 h
            </text>

            {/* Live frequency point */}
            <circle cx={liveNuX} cy={liveEkY} r={6.5} fill={telemetry.spectralHex} opacity="0.25" />
            <circle
              cx={liveNuX}
              cy={liveEkY}
              r={3.6}
              fill={telemetry.spectralHex}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          </svg>
        )}
      </div>

      {/* Concise Einstein Equation Breakdown */}
      <div className="mb-3.5 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-900">爱因斯坦光电效应方程</span>
          <span className="font-medium text-sky-700">E<sub>km</sub> = hν - W₀</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">光子能量 hν</span>
          <span className="font-semibold text-slate-900">
            {telemetry.photonEnergyEv.toFixed(2)} eV
            <span className="ml-1.5 text-[11px] font-medium text-slate-400">
              {telemetry.photonEnergyEv > telemetry.workFunctionEv ? '>' : '≤'} W₀ ({telemetry.workFunctionEv.toFixed(2)} eV)
            </span>
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">截止波长 λ₀</span>
          <span className="font-medium text-slate-700">
            {telemetry.cutoffWavelengthNm.toFixed(0)} nm
          </span>
        </div>
      </div>

      {/* Quick Verification Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              lampOn: true,
              wavelengthNm: 400,
              metalId: 'na',
              voltageV: -Math.round(Math.max(0.1, 1240 / 400 - 2.29) * 20) / 20,
              intensity: 0.8,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          遏止临界
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              lampOn: true,
              wavelengthNm: 660,
              metalId: 'na',
              voltageV: 2.0,
              intensity: 1.0,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          红光截止
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              lampOn: true,
              wavelengthNm: 300,
              metalId: 'na',
              voltageV: 2.0,
              intensity: 1.0,
            })
          }
          className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          强紫外光
        </button>
      </div>
    </div>
  );
};
