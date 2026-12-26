import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import {
  sampleCurrentCurves,
  SIM_DURATION_S,
  SWITCH_CLOSE_T,
  SWITCH_OPEN_T,
} from '../physics';
import { SelfInductionConfig, SelfInductionTelemetry } from '../types';

interface DataSheetProps {
  config: SelfInductionConfig;
  telemetry: SelfInductionTelemetry;
  onApplyPreset: (patch: Partial<SelfInductionConfig>) => void;
  onClose: () => void;
}

const CUTOFF_PRESETS: {
  id: string;
  label: string;
  patch: Partial<SelfInductionConfig>;
}[] = [
  {
    id: 'flash',
    label: 'I_L > I_灯 闪亮',
    patch: { mode: 'cutoff', coilResistanceOhm: 4, bulbResistanceOhm: 12, inductanceH: 2.0 },
  },
  {
    id: 'smooth',
    label: 'I_L = I_灯 缓暗',
    patch: { mode: 'cutoff', coilResistanceOhm: 12, bulbResistanceOhm: 12, inductanceH: 2.0 },
  },
  {
    id: 'drop',
    label: 'I_L < I_灯 骤暗',
    patch: { mode: 'cutoff', coilResistanceOhm: 18, bulbResistanceOhm: 8, inductanceH: 2.0 },
  },
];

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  onApplyPreset,
  onClose,
}) => {
  const isCutoff = config.mode === 'cutoff';

  const samples = useMemo(() => sampleCurrentCurves(config, 160), [config]);

  // Compute clean SVG coordinate bounds
  const svgW = 324;
  const svgH = 148;
  const padL = 32;
  const padR = 12;
  const padT = 14;
  const padB = 20;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const { maxAbsI, zeroY, coilPath, bulbPath, bulbBPath, cursorX, coilDotY, bulbDotY, bulbBDotY } =
    useMemo(() => {
      let peak = 0.6;
      for (const s of samples) {
        peak = Math.max(peak, Math.abs(s.iL), Math.abs(s.iBulb), Math.abs(s.iBulbB));
      }
      const maxI = Math.ceil(peak * 1.15 * 10) / 10;

      const xOf = (t: number) => padL + (t / SIM_DURATION_S) * plotW;
      const yOf = (val: number) => {
        if (isCutoff) {
          // Symmetrical [-maxI, +maxI] so the negative reverse current spike is crystal clear
          const midY = padT + plotH * 0.5;
          return midY - (val / maxI) * (plotH * 0.46);
        }
        // Unipolar [0, +maxI] for turn-on comparison
        return padT + plotH - (val / maxI) * (plotH * 0.9);
      };

      const toPath = (fn: (s: (typeof samples)[number]) => number) =>
        samples
          .map((s, idx) => `${idx === 0 ? 'M' : 'L'}${xOf(s.t).toFixed(1)},${yOf(fn(s)).toFixed(1)}`)
          .join(' ');

      return {
        maxAbsI: maxI,
        zeroY: yOf(0),
        coilPath: toPath((s) => s.iL),
        bulbPath: toPath((s) => s.iBulb),
        bulbBPath: toPath((s) => s.iBulbB),
        cursorX: xOf(telemetry.timeS),
        coilDotY: yOf(telemetry.iInductorA),
        bulbDotY: yOf(telemetry.iBulbA),
        bulbBDotY: yOf(telemetry.iBulbBA),
      };
    }, [samples, isCutoff, plotW, plotH, telemetry.timeS, telemetry.iInductorA, telemetry.iBulbA, telemetry.iBulbBA]);

  const closeX = padL + (SWITCH_CLOSE_T / SIM_DURATION_S) * plotW;
  const openX = padL + (SWITCH_OPEN_T / SIM_DURATION_S) * plotW;

  const conditionBadge = isCutoff
    ? telemetry.flashOutcome === 'flash'
      ? {
          text: 'I_L > I_灯 闪亮',
          cls: 'bg-amber-500/15 text-amber-800 ring-amber-500/30',
        }
      : telemetry.flashOutcome === 'smooth'
        ? {
            text: 'I_L = I_灯 不闪亮（缓暗）',
            cls: 'bg-slate-900/[0.06] text-slate-700 ring-slate-900/10',
          }
        : {
            text: 'I_L < I_灯 不闪亮（骤暗）',
            cls: 'bg-rose-500/12 text-rose-700 ring-rose-500/25',
          }
    : {
        text: '灯 B 瞬亮  灯 A 缓亮',
        cls: 'bg-blue-500/12 text-blue-700 ring-blue-500/25',
      };

  const formatSigned = (v: number) => {
    if (Math.abs(v) < 0.005) return '0.00';
    return v < 0 ? `-${Math.abs(v).toFixed(2)}` : v.toFixed(2);
  };

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[384px] sm:w-[372px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <div className="text-[15px] font-semibold tracking-tight text-slate-900">
            实时电流与波形
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-slate-500">
            {isCutoff ? '断电自感（并联闪亮）' : '通电自感（串联支路对比）'}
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

      {/* Symmetrical Live Readout Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
          <div className="text-[11px] font-semibold text-blue-700">
            {isCutoff ? '线圈电流 i_L' : '支路 A 电流 i_A'}
          </div>
          <div className="mt-1 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
            {telemetry.iInductorA.toFixed(2)}
            <span className="ml-1 text-[12px] font-medium text-slate-500">A</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            稳态 I<sub>L</sub> = {telemetry.iSteadyCoilA.toFixed(2)} A
          </div>
        </div>

        <div className="rounded-[18px] bg-white/70 px-3.5 py-2.5 ring-1 ring-white/85">
          <div
            className={`text-[11px] font-semibold ${
              isCutoff && telemetry.iBulbA < -0.01 ? 'text-rose-600' : 'text-amber-700'
            }`}
          >
            {isCutoff
              ? telemetry.iBulbA < -0.01
                ? '灯泡电流 i_灯（反向）'
                : '灯泡电流 i_灯'
              : '支路 B 电流 i_B'}
          </div>
          <div
            className={`mt-1 text-[22px] font-bold tracking-tight tabular-nums ${
              isCutoff && telemetry.iBulbA < -0.01 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {isCutoff ? formatSigned(telemetry.iBulbA) : telemetry.iBulbBA.toFixed(2)}
            <span className="ml-1 text-[12px] font-medium text-slate-500">A</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            稳态 I<sub>灯</sub> = {telemetry.iSteadyBulbA.toFixed(2)} A
          </div>
        </div>
      </div>

      {/* Flash Condition & Self-EMF Strip */}
      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[16px] bg-white/60 px-3 py-2 ring-1 ring-white/80">
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${conditionBadge.cls}`}
        >
          {conditionBadge.text}
        </span>
        <span className="text-[11.5px] font-medium text-slate-600 tabular-nums">
          E<sub>L</sub> = {formatSigned(telemetry.selfEmfV)} V
        </span>
      </div>

      {/* Live Dual i-t SVG Graph */}
      <div className="mt-3 rounded-[20px] bg-white/72 p-3 ring-1 ring-white/85">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-700">i - t 波形图</span>
          <div className="flex items-center gap-3 font-medium">
            <span className="text-blue-700">
              {isCutoff ? '━ i_L' : '━ i_A'}
            </span>
            <span className="text-amber-600">
              {isCutoff ? '━ i_灯' : '━ i_B'}
            </span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label="电流随时间变化图像"
        >
          {/* Horizontal zero axis */}
          <line
            x1={padL}
            y1={zeroY}
            x2={svgW - padR}
            y2={zeroY}
            stroke="#94a3b8"
            strokeWidth={1}
          />

          {/* Top & bottom guides */}
          <line
            x1={padL}
            y1={padT + 4}
            x2={svgW - padR}
            y2={padT + 4}
            stroke="#e2e8f0"
            strokeDasharray="3 3"
            strokeWidth={1}
          />
          {isCutoff && (
            <line
              x1={padL}
              y1={svgH - padB - 4}
              x2={svgW - padR}
              y2={svgH - padB - 4}
              stroke="#e2e8f0"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          )}

          {/* Switch close / open vertical markers */}
          <line
            x1={closeX}
            y1={padT}
            x2={closeX}
            y2={svgH - padB}
            stroke="#94a3b8"
            strokeDasharray="3 3"
            strokeWidth={1}
          />
          <text
            x={closeX + 3}
            y={padT + 9}
            fontSize={9}
            fill="#64748b"
          >
            闭合
          </text>

          {isCutoff && (
            <>
              <line
                x1={openX}
                y1={padT}
                x2={openX}
                y2={svgH - padB}
                stroke="#f43f5e"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <text
                x={openX + 3}
                y={padT + 9}
                fontSize={9}
                fill="#e11d48"
              >
                断开
              </text>
            </>
          )}

          {/* Y-axis labels */}
          <text x={padL - 4} y={padT + 8} textAnchor="end" fontSize={9} fill="#64748b">
            +{maxAbsI.toFixed(1)}
          </text>
          <text x={padL - 4} y={zeroY + 3} textAnchor="end" fontSize={9} fill="#64748b">
            0
          </text>
          {isCutoff && (
            <text x={padL - 4} y={svgH - padB - 2} textAnchor="end" fontSize={9} fill="#64748b">
              -{maxAbsI.toFixed(1)}
            </text>
          )}

          {/* X-axis time labels */}
          <text x={padL} y={svgH - 4} fontSize={9} fill="#64748b">
            0 s
          </text>
          <text x={openX} y={svgH - 4} textAnchor="middle" fontSize={9} fill="#64748b">
            2.0 s
          </text>
          <text x={svgW - padR} y={svgH - 4} textAnchor="end" fontSize={9} fill="#64748b">
            4.0 s
          </text>

          {/* Current curves */}
          <path
            d={coilPath}
            fill="none"
            stroke="#2563eb"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <path
            d={isCutoff ? bulbPath : bulbBPath}
            fill="none"
            stroke={isCutoff ? '#f59e0b' : '#d97706'}
            strokeWidth={2}
            strokeLinejoin="round"
          />

          {/* Live time playhead */}
          <line
            x1={cursorX}
            y1={padT}
            x2={cursorX}
            y2={svgH - padB}
            stroke="#0f172a"
            strokeWidth={1.2}
            strokeOpacity={0.55}
          />
          <circle cx={cursorX} cy={coilDotY} r={3.5} fill="#2563eb" stroke="#ffffff" strokeWidth={1.2} />
          <circle
            cx={cursorX}
            cy={isCutoff ? bulbDotY : bulbBDotY}
            r={3.5}
            fill={isCutoff && telemetry.iBulbA < -0.01 ? '#f43f5e' : '#f59e0b'}
            stroke="#ffffff"
            strokeWidth={1.2}
          />
        </svg>
      </div>

      {/* 3 Classic High-School Cut-off Presets */}
      {isCutoff && (
        <div className="mt-3">
          <div className="mb-1.5 text-[11px] font-semibold text-slate-500">
            经典闪亮条件对比
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {CUTOFF_PRESETS.map((p) => {
              const active =
                config.coilResistanceOhm === p.patch.coilResistanceOhm &&
                config.bulbResistanceOhm === p.patch.bulbResistanceOhm;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onApplyPreset(p.patch)}
                  className={`rounded-xl px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white/75 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
