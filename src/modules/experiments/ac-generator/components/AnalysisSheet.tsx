import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { AcGeneratorConfig, AcGeneratorTelemetry } from '../types';

interface AnalysisSheetProps {
  config: AcGeneratorConfig;
  telemetry: AcGeneratorTelemetry;
  onJumpAngle: (deg: number) => void;
  onClose: () => void;
}

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  config,
  telemetry,
  onJumpAngle,
  onClose,
}) => {
  const svgW = 280;
  const plotH = 68;
  const gap = 22;
  const padL = 34;
  const padR = 12;
  const padT = 12;
  const padB = 20;
  const svgH = padT + plotH + gap + plotH + padB;
  const plotW = svgW - padL - padR;

  const phiTop = padT;
  const phiMid = phiTop + plotH / 2;
  const emfTop = padT + plotH + gap;
  const emfMid = emfTop + plotH / 2;

  const phaseFrac = telemetry.thetaRad / (Math.PI * 2);
  const cursorX = padL + phaseFrac * plotW;

  const { phiPath, emfPath } = useMemo(() => {
    const phiPts: string[] = [];
    const emfPts: string[] = [];
    const steps = 96;
    const amp = plotH * 0.4;

    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const rad = f * Math.PI * 2;
      const x = padL + f * plotW;
      const yPhi = phiMid - Math.cos(rad) * amp;
      const yEmf = emfMid - Math.sin(rad) * amp;
      phiPts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${yPhi.toFixed(1)}`);
      emfPts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${yEmf.toFixed(1)}`);
    }
    return { phiPath: phiPts.join(' '), emfPath: emfPts.join(' ') };
  }, [padL, plotW, plotH, phiMid, emfMid]);

  const amp = plotH * 0.4;
  const livePhiY = phiMid - Math.cos(telemetry.thetaRad) * amp;
  const liveEmfY = emfMid - Math.sin(telemetry.thetaRad) * amp;

  const formatSigned = (val: number, digits: number) => {
    if (Math.abs(val) < Math.pow(10, -digits) * 0.5) {
      return (0).toFixed(digits);
    }
    return `${val > 0 ? '+' : ''}${val.toFixed(digits)}`;
  };

  const stateTag = telemetry.atNeutralPlane
    ? '中性面 Φ最大 e=0'
    : telemetry.atParallelPlane
      ? '平行磁场 Φ=0 e最大'
      : `θ = ${telemetry.thetaDeg.toFixed(0)}°`;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[364px] sm:w-[356px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">交流波形与数据</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500 tabular-nums">
            {stateTag}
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
      <div className="relative mb-3 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="flex flex-col items-start pr-3">
          <div className="text-[11px] font-semibold text-sky-700">磁通量 Φ</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[21px] font-semibold leading-none tracking-tight text-slate-900">
              {formatSigned(telemetry.phi, 3)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">Wb</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            Φ<sub>m</sub> {telemetry.phiMax.toFixed(3)} Wb
          </div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 w-px -translate-x-1/2 bg-slate-900/[0.08]" />

        <div className="flex flex-col items-end pl-3 text-right">
          <div className="text-[11px] font-semibold text-rose-700">瞬时电动势 e</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[21px] font-semibold leading-none tracking-tight text-slate-900">
              {formatSigned(telemetry.emf, 2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">V</span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            i {formatSigned(telemetry.current, 2)} A
          </div>
        </div>
      </div>

      {/* Peak & RMS Summary */}
      <div className="mb-3 grid grid-cols-2 gap-2 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[11.5px] ring-1 ring-white/75 tabular-nums">
        <div>
          <div className="text-slate-500">峰值 E<sub>m</sub> / 有效值 E</div>
          <div className="mt-0.5 font-semibold text-slate-900">
            {telemetry.emfMax.toFixed(2)} V / {telemetry.emfEff.toFixed(2)} V
          </div>
        </div>
        <div className="text-right">
          <div className="text-slate-500">周期 T / 频率 f</div>
          <div className="mt-0.5 font-semibold text-slate-900">
            {telemetry.period.toFixed(2)} s / {telemetry.frequency.toFixed(2)} Hz
          </div>
        </div>
      </div>

      {/* Synchronized Dual Stacked SVG Waveforms (Φ-t cosine & e-t sine) */}
      <div className="mb-3 rounded-[20px] bg-white/58 p-3 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span className="font-medium text-sky-700">Φ - t 余弦波</span>
          <span className="font-medium text-rose-700">e - t 正弦波</span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {/* Quarter-period vertical gridlines */}
          {[0.25, 0.5, 0.75, 1].map((frac) => {
            const gx = padL + frac * plotW;
            return (
              <line
                key={frac}
                x1={gx}
                y1={phiTop}
                x2={gx}
                y2={emfTop + plotH}
                stroke="rgba(15,23,42,0.07)"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
            );
          })}

          {/* Top Plot: Φ - t (Cosine) */}
          <line
            x1={padL}
            y1={phiMid}
            x2={padL + plotW}
            y2={phiMid}
            stroke="rgba(15,23,42,0.22)"
            strokeWidth="1"
          />
          <line
            x1={padL}
            y1={phiTop}
            x2={padL}
            y2={phiTop + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />
          <text x={padL - 5} y={phiTop + 8} textAnchor="end" fontSize="8.5" fill="#0369a1">
            +Φm
          </text>
          <text x={padL - 5} y={phiMid + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={phiTop + plotH - 2} textAnchor="end" fontSize="8.5" fill="#0369a1">
            −Φm
          </text>

          <path
            d={phiPath}
            fill="none"
            stroke="#0284c7"
            strokeWidth="1.9"
            strokeLinecap="round"
          />

          {/* Bottom Plot: e - t (Sine) */}
          <line
            x1={padL}
            y1={emfMid}
            x2={padL + plotW}
            y2={emfMid}
            stroke="rgba(15,23,42,0.22)"
            strokeWidth="1"
          />
          <line
            x1={padL}
            y1={emfTop}
            x2={padL}
            y2={emfTop + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
          />
          <text x={padL - 5} y={emfTop + 8} textAnchor="end" fontSize="8.5" fill="#be123c">
            +Em
          </text>
          <text x={padL - 5} y={emfMid + 3} textAnchor="end" fontSize="8.5" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={emfTop + plotH - 2} textAnchor="end" fontSize="8.5" fill="#be123c">
            −Em
          </text>

          <path
            d={emfPath}
            fill="none"
            stroke="#dc2626"
            strokeWidth="1.9"
            strokeLinecap="round"
          />

          {/* Time axis labels */}
          <text x={padL} y={emfTop + plotH + 14} fontSize="8.5" fill="#64748b">
            0
          </text>
          <text x={padL + plotW * 0.25} y={emfTop + plotH + 14} textAnchor="middle" fontSize="8.5" fill="#64748b">
            T/4
          </text>
          <text x={padL + plotW * 0.5} y={emfTop + plotH + 14} textAnchor="middle" fontSize="8.5" fill="#64748b">
            T/2
          </text>
          <text x={padL + plotW * 0.75} y={emfTop + plotH + 14} textAnchor="middle" fontSize="8.5" fill="#64748b">
            3T/4
          </text>
          <text x={padL + plotW} y={emfTop + plotH + 14} textAnchor="end" fontSize="8.5" fill="#64748b">
            T
          </text>

          {/* Synchronized vertical moving time cursor */}
          <line
            x1={cursorX}
            y1={phiTop}
            x2={cursorX}
            y2={emfTop + plotH}
            stroke="#0f172a"
            strokeWidth="1.1"
            strokeDasharray="2.5 2.5"
            opacity="0.45"
          />

          {/* Live moving points */}
          <circle cx={cursorX} cy={livePhiY} r={6.5} fill="#0284c7" opacity="0.2" />
          <circle
            cx={cursorX}
            cy={livePhiY}
            r={3.5}
            fill="#0284c7"
            stroke="#ffffff"
            strokeWidth="1.4"
          />

          <circle cx={cursorX} cy={liveEmfY} r={6.5} fill="#dc2626" opacity="0.2" />
          <circle
            cx={cursorX}
            cy={liveEmfY}
            r={3.5}
            fill="#dc2626"
            stroke="#ffffff"
            strokeWidth="1.4"
          />
        </svg>

        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span>E<sub>m</sub> = NBSω</span>
          <span>
            N={config.turnsN} B={config.fieldB.toFixed(1)} T S={config.areaS.toFixed(2)} m²
          </span>
        </div>
      </div>

      {/* Quick Jump Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onJumpAngle(0)}
          className="rounded-full bg-white/80 py-1.5 text-[12px] font-medium text-slate-800 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          中性面 θ=0°
        </button>
        <button
          type="button"
          onClick={() => onJumpAngle(90)}
          className="rounded-full bg-slate-900 py-1.5 text-[12px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          垂直中性面 θ=90°
        </button>
      </div>
    </div>
  );
};
