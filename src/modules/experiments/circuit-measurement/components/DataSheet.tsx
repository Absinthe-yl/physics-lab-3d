import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { buildUIChartData } from '../physics';
import { CircuitMeasurementConfig, CircuitMeasurementTelemetry } from '../types';

interface DataSheetProps {
  config: CircuitMeasurementConfig;
  telemetry: CircuitMeasurementTelemetry;
  onClose: () => void;
}

function formatCurrent(iA: number): string {
  if (iA < 0.1) {
    return `${(iA * 1000).toFixed(1)} mA`;
  }
  return `${iA.toFixed(3)} A`;
}

function formatSignedPercent(ratio: number): string {
  const pct = ratio * 100;
  if (Math.abs(pct) < 0.05) return '0.0%';
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

function formatAxisI(iA: number, maxI: number): string {
  if (maxI < 0.1) return `${(iA * 1000).toFixed(0)}`;
  if (maxI < 1) return iA.toFixed(2);
  return iA.toFixed(1);
}

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  onClose,
}) => {
  const isRes = config.mode === 'resistance';

  const chart = useMemo(
    () => buildUIChartData(config, telemetry),
    [config, telemetry]
  );

  // SVG layout dimensions
  const svgW = 324;
  const svgH = 166;
  const padL = 38;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const xOf = (iA: number) => padL + (iA / Math.max(1e-6, chart.maxI)) * plotW;
  const yOf = (uV: number) =>
    padT + plotH - (uV / Math.max(1e-6, chart.maxU)) * plotH;

  const [t0, t1] = chart.trueLine;
  const [m0, m1] = chart.measuredLine;
  const opX = xOf(chart.operatingPoint.iA);
  const opY = yOf(chart.operatingPoint.uV);
  const intX = xOf(chart.intersectionPoint.iA);
  const intY = yOf(chart.intersectionPoint.uV);

  const iUnit = chart.maxI < 0.1 ? 'mA' : 'A';

  const subtitle = isRes
    ? config.resistanceWiring === 'internal'
      ? '伏安法测电阻 电流表内接'
      : '伏安法测电阻 电流表外接'
    : config.emfWiring === 'source-external'
      ? '测电动势与内阻 相对电源外接'
      : '测电动势与内阻 相对电源内接';

  const resAbsErr = Math.abs(telemetry.rRelativeError);
  const resErrTone =
    resAbsErr <= 0.02
      ? 'text-emerald-700'
      : resAbsErr <= 0.06
        ? 'text-amber-700'
        : 'text-rose-600';

  const isRecommended =
    isRes && config.resistanceWiring === telemetry.recommendedResistanceWiring;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[384px] sm:w-[372px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <div className="text-[15px] font-semibold tracking-tight text-slate-900">
            测量数据与 U - I 图像
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-slate-500">
            {subtitle}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Primary Readout Cards */}
      {isRes ? (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-blue-700">
                测量电阻 R<sub>测</sub>
              </div>
              <div className="mt-1 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
                {telemetry.rMeasuredOhm.toFixed(1)}
                <span className="ml-1 text-[12px] font-medium text-slate-500">Ω</span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                真实 R<sub>真</sub> = {telemetry.rTrueOhm.toFixed(1)} Ω
              </div>
            </div>

            <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-slate-600">
                相对误差
              </div>
              <div
                className={`mt-1 text-[22px] font-bold tracking-tight tabular-nums ${resErrTone}`}
              >
                {formatSignedPercent(telemetry.rRelativeError)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {config.resistanceWiring === 'internal'
                  ? '偏大（电流表分压）'
                  : '偏小（电压表分流）'}
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[16px] bg-white/60 px-3 py-2 ring-1 ring-white/80">
            <span className="text-[11.5px] font-medium text-slate-600 tabular-nums">
              临界 R<sub>0</sub> = {telemetry.rCriticalOhm.toFixed(1)} Ω
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                isRecommended
                  ? 'bg-emerald-500/12 text-emerald-700 ring-emerald-500/25'
                  : 'bg-amber-500/15 text-amber-800 ring-amber-500/30'
              }`}
            >
              {telemetry.recommendedResistanceWiring === 'internal'
                ? '大电阻 宜内接'
                : '小电阻 宜外接'}
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-blue-700">
                测得电动势 E<sub>测</sub>
              </div>
              <div className="mt-1 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
                {telemetry.eMeasuredV.toFixed(2)}
                <span className="ml-1 text-[12px] font-medium text-slate-500">V</span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                真实 E<sub>真</sub> = {telemetry.eTrueV.toFixed(2)} V ({formatSignedPercent(telemetry.eRelativeError)})
              </div>
            </div>

            <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
              <div className="text-[11px] font-semibold text-amber-700">
                测得内阻 r<sub>测</sub>
              </div>
              <div className="mt-1 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
                {telemetry.rIntMeasuredOhm.toFixed(2)}
                <span className="ml-1 text-[12px] font-medium text-slate-500">Ω</span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                真实 r<sub>真</sub> = {telemetry.rIntTrueOhm.toFixed(2)} Ω ({formatSignedPercent(telemetry.rIntRelativeError)})
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[16px] bg-white/60 px-3 py-2 ring-1 ring-white/80 text-[11.5px]">
            <span className="font-semibold text-slate-700">
              {config.emfWiring === 'source-external'
                ? 'E_测 < E_真  r_测 < r_真'
                : 'E_测 = E_真  r_测 > r_真'}
            </span>
            <span className="text-slate-500">
              {config.emfWiring === 'source-external'
                ? '电压表分流'
                : '电流表分压'}
            </span>
          </div>
        </>
      )}

      {/* Crisp SVG U - I Comparison Graph */}
      <div className="mt-3 rounded-[20px] bg-white/72 p-3 ring-1 ring-white/85">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-700">U - I 特性对比</span>
          <div className="flex items-center gap-3 font-medium">
            <span className="text-slate-500">╌ 真实直线</span>
            <span className="text-blue-700">━ 测量直线</span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label="U-I 真实与测量直线对比图"
        >
          {/* Grid lines */}
          {[0.25, 0.5, 0.75, 1].map((frac) => {
            const gy = padT + plotH * (1 - frac);
            const gx = padL + plotW * frac;
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={gy}
                  x2={svgW - padR}
                  y2={gy}
                  stroke="#e2e8f0"
                  strokeDasharray="2 3"
                  strokeWidth={0.9}
                />
                <line
                  x1={gx}
                  y1={padT}
                  x2={gx}
                  y2={padT + plotH}
                  stroke="#e2e8f0"
                  strokeDasharray="2 3"
                  strokeWidth={0.9}
                />
              </g>
            );
          })}

          {/* Axes */}
          <line
            x1={padL}
            y1={padT + plotH}
            x2={svgW - padR + 4}
            y2={padT + plotH}
            stroke="#64748b"
            strokeWidth={1.2}
          />
          <line
            x1={padL}
            y1={padT - 4}
            x2={padL}
            y2={padT + plotH}
            stroke="#64748b"
            strokeWidth={1.2}
          />

          {/* Axis Titles */}
          <text
            x={padL - 4}
            y={padT - 6}
            textAnchor="end"
            fontSize={9.5}
            fontWeight={600}
            fill="#475569"
          >
            U / V
          </text>
          <text
            x={svgW - padR + 2}
            y={svgH - 4}
            textAnchor="end"
            fontSize={9.5}
            fontWeight={600}
            fill="#475569"
          >
            I / {iUnit}
          </text>

          {/* Y ticks */}
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize={9} fill="#64748b">
            {chart.maxU.toFixed(1)}
          </text>
          <text
            x={padL - 5}
            y={padT + plotH * 0.5 + 3}
            textAnchor="end"
            fontSize={9}
            fill="#64748b"
          >
            {(chart.maxU * 0.5).toFixed(1)}
          </text>
          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize={9} fill="#64748b">
            0
          </text>

          {/* X ticks */}
          <text
            x={padL + plotW * 0.5}
            y={padT + plotH + 12}
            textAnchor="middle"
            fontSize={9}
            fill="#64748b"
          >
            {formatAxisI(chart.maxI * 0.5, chart.maxI)}
          </text>
          <text
            x={padL + plotW}
            y={padT + plotH + 12}
            textAnchor="middle"
            fontSize={9}
            fill="#64748b"
          >
            {formatAxisI(chart.maxI, chart.maxI)}
          </text>

          {/* True U-I line (dashed) */}
          <line
            x1={xOf(t0.iA)}
            y1={yOf(t0.uV)}
            x2={xOf(t1.iA)}
            y2={yOf(t1.uV)}
            stroke="#64748b"
            strokeWidth={1.9}
            strokeDasharray="5 3.5"
          />

          {/* Measured U-I line (solid) */}
          <line
            x1={xOf(m0.iA)}
            y1={yOf(m0.uV)}
            x2={xOf(m1.iA)}
            y2={yOf(m1.uV)}
            stroke="#2563eb"
            strokeWidth={2.3}
          />

          {/* Shared invariant intercept marker in EMF mode */}
          {!isRes && (
            <circle
              cx={intX}
              cy={intY}
              r={3}
              fill="#ffffff"
              stroke="#475569"
              strokeWidth={1.5}
            />
          )}

          {/* Operating point projection guides */}
          <line
            x1={opX}
            y1={opY}
            x2={opX}
            y2={padT + plotH}
            stroke="#2563eb"
            strokeDasharray="2.5 2.5"
            strokeWidth={1}
            strokeOpacity={0.55}
          />
          <line
            x1={padL}
            y1={opY}
            x2={opX}
            y2={opY}
            stroke="#2563eb"
            strokeDasharray="2.5 2.5"
            strokeWidth={1}
            strokeOpacity={0.55}
          />

          {/* Live rheostat operating point */}
          <circle
            cx={opX}
            cy={opY}
            r={4.5}
            fill="#2563eb"
            stroke="#ffffff"
            strokeWidth={1.6}
          />
        </svg>
      </div>

      {/* Live Meter & Rheostat Strip */}
      <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
        <div className="rounded-[14px] bg-white/62 px-2 py-1.5 ring-1 ring-white/80">
          <div className="text-[10px] font-medium text-slate-500">电压表示数</div>
          <div className="mt-0.5 text-[12.5px] font-semibold text-blue-700 tabular-nums">
            {telemetry.uMeasuredV.toFixed(2)} V
          </div>
        </div>
        <div className="rounded-[14px] bg-white/62 px-2 py-1.5 ring-1 ring-white/80">
          <div className="text-[10px] font-medium text-slate-500">电流表示数</div>
          <div className="mt-0.5 text-[12.5px] font-semibold text-rose-600 tabular-nums">
            {formatCurrent(telemetry.iMeasuredA)}
          </div>
        </div>
        <div className="rounded-[14px] bg-white/62 px-2 py-1.5 ring-1 ring-white/80">
          <div className="text-[10px] font-medium text-slate-500">变阻器接入</div>
          <div className="mt-0.5 text-[12.5px] font-semibold text-slate-800 tabular-nums">
            {telemetry.rRheostatOhm.toFixed(1)} Ω
          </div>
        </div>
      </div>
    </div>
  );
};
