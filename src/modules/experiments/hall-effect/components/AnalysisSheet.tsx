import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { computeHallVoltageMv } from '../physics';
import {
  HALL_MAX_B_T,
  HallEffectConfig,
  HallEffectTelemetry,
} from '../types';

interface AnalysisSheetProps {
  config: HallEffectConfig;
  telemetry: HallEffectTelemetry;
  onDemoPreset: (patch: Partial<HallEffectConfig>) => void;
  onClose: () => void;
}

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  config,
  telemetry,
  onDemoPreset,
  onClose,
}) => {
  const isElectron = config.carrierType === 'electron';
  const hasSignal = telemetry.absUHallMv > 0.01;
  const compareSign = !hasSignal
    ? '='
    : telemetry.uHallMv > 0
      ? '>'
      : '<';

  // Live signed U_H - B linear graph (B from 0 to 1.0 T, signed U_MN on Y)
  const svgW = 268;
  const svgH = 148;
  const padL = 38;
  const padR = 14;
  const padT = 14;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const midY = padT + plotH / 2;

  const maxLineAbsMv = Math.abs(
    computeHallVoltageMv(
      HALL_MAX_B_T,
      Math.max(1.0, config.currentA),
      config.thicknessMm,
      config.carrierType,
      config.magneticDir
    )
  );
  const yLimit = Math.max(25, Math.ceil((maxLineAbsMv + 4) / 10) * 10);

  const toX = (b: number) =>
    padL + (Math.max(0, Math.min(HALL_MAX_B_T, b)) / HALL_MAX_B_T) * plotW;
  const toY = (uMv: number) =>
    midY - (Math.max(-yLimit, Math.min(yLimit, uMv)) / yLimit) * (plotH / 2);

  const { activeLineEnd, oppositeLineEnd } = useMemo(() => {
    const activeEndMv = computeHallVoltageMv(
      HALL_MAX_B_T,
      config.currentA,
      config.thicknessMm,
      config.carrierType,
      config.magneticDir
    );
    const oppositeType = config.carrierType === 'electron' ? 'positive' : 'electron';
    const oppositeEndMv = computeHallVoltageMv(
      HALL_MAX_B_T,
      config.currentA,
      config.thicknessMm,
      oppositeType,
      config.magneticDir
    );
    return {
      activeLineEnd: { x: toX(HALL_MAX_B_T), y: toY(activeEndMv) },
      oppositeLineEnd: { x: toX(HALL_MAX_B_T), y: toY(oppositeEndMv) },
    };
  }, [config.currentA, config.thicknessMm, config.carrierType, config.magneticDir, yLimit]);

  const liveX = toX(config.magneticFieldT);
  const liveY = toY(telemetry.uHallMv);
  const activeStroke = telemetry.uHallMv >= 0 ? '#e11d48' : '#2563eb';
  const signPrefix = telemetry.uHallMv > 0.01 ? '+' : telemetry.uHallMv < -0.01 ? '-' : '';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[360px] sm:w-[348px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">数据与规律</span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {isElectron ? '电子导电 (-e)' : '正离子导电 (+q)'}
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

      {/* Symmetrical Hall Voltage & Drift Velocity Card */}
      <div className="relative mb-3.5 grid grid-cols-2 rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="flex flex-col items-start pr-4">
          <div className="text-[11px] font-semibold text-slate-500">霍尔电压 U_MN</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span
              className={`text-[22px] font-semibold leading-none tracking-tight ${
                telemetry.uHallMv > 0.01
                  ? 'text-rose-700'
                  : telemetry.uHallMv < -0.01
                    ? 'text-blue-700'
                    : 'text-slate-900'
              }`}
            >
              {signPrefix}
              {telemetry.absUHallMv.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">mV</span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            φ_M {compareSign} φ_N
          </div>
        </div>

        <div className="pointer-events-none absolute inset-y-3 left-1/2 flex -translate-x-1/2 flex-col items-center justify-center">
          <div className="h-full w-px bg-slate-900/[0.08]" />
          <span
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold shadow-xs ring-1 ${
              telemetry.uHallMv > 0.01
                ? 'bg-rose-50 text-rose-600 ring-rose-200/80'
                : telemetry.uHallMv < -0.01
                  ? 'bg-blue-50 text-blue-600 ring-blue-200/80'
                  : 'bg-white text-slate-500 ring-slate-200/90'
            }`}
          >
            {compareSign}
          </span>
        </div>

        <div className="flex flex-col items-end pl-4 text-right">
          <div className="text-[11px] font-semibold text-slate-500">定向漂移速度 v</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
              {telemetry.driftSpeedMs.toFixed(2)}
            </span>
            <span className="text-[11px] font-medium text-slate-400">m/s</span>
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            E_H {telemetry.hallFieldVm.toFixed(2)} V/m
          </div>
        </div>
      </div>

      {/* Live U_H - B Linear Graph */}
      <div className="mb-3.5 rounded-[20px] bg-white/56 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
          <span>U_MN 随磁感应强度 B 线性关系</span>
          <span>d = {config.thicknessMm.toFixed(1)} mm</span>
        </div>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full overflow-visible">
          {/* Horizontal grid lines */}
          {[-1, -0.5, 0.5, 1].map((f) => {
            const gy = midY - f * (plotH / 2);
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

          {/* Axes */}
          <line
            x1={padL}
            y1={midY}
            x2={padL + plotW}
            y2={midY}
            stroke="rgba(15,23,42,0.32)"
            strokeWidth="1.2"
          />
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.32)"
            strokeWidth="1.2"
          />

          {/* Y axis labels */}
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            +{yLimit}
          </text>
          <text x={padL - 5} y={midY + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + plotH + 2} textAnchor="end" fontSize="9" fill="#64748b">
            -{yLimit}
          </text>

          {/* X axis labels */}
          <text x={padL} y={padT + plotH + 14} fontSize="9" fill="#64748b">
            0 T
          </text>
          <text x={padL + plotW / 2} y={padT + plotH + 14} textAnchor="middle" fontSize="9" fill="#64748b">
            0.5 T
          </text>
          <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#64748b">
            1.0 T
          </text>

          {/* Opposite carrier reference line (dashed) */}
          <line
            x1={padL}
            y1={midY}
            x2={oppositeLineEnd.x}
            y2={oppositeLineEnd.y}
            stroke="#94a3b8"
            strokeWidth="1.3"
            strokeDasharray="3.5 3"
            opacity="0.7"
          />

          {/* Active carrier linear line */}
          <line
            x1={padL}
            y1={midY}
            x2={activeLineEnd.x}
            y2={activeLineEnd.y}
            stroke={activeStroke}
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Vertical B guide */}
          <line
            x1={liveX}
            y1={padT}
            x2={liveX}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth="1"
            strokeDasharray="2.5 2.5"
            opacity="0.3"
          />

          {/* Live point */}
          <circle cx={liveX} cy={liveY} r={7} fill={activeStroke} opacity="0.18" />
          <circle
            cx={liveX}
            cy={liveY}
            r={3.8}
            fill={activeStroke}
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Formula Breakdown */}
      <div className="mb-3.5 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-900">稳态受力平衡</span>
          <span className="font-medium text-emerald-700">qE_H = qvB</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">霍尔电压公式</span>
          <span className="font-semibold text-slate-900">
            U_H = BI / (nqd)
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">电流微观式</span>
          <span className="font-medium text-slate-700">
            v = I / (nqS) = {telemetry.driftSpeedMs.toFixed(2)} m/s
          </span>
        </div>
      </div>

      {/* Quick Verification Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              carrierType: 'electron',
              magneticDir: 'down',
              magneticFieldT: 0.6,
              currentA: 2.5,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          电子导电
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              carrierType: 'positive',
              magneticDir: 'down',
              magneticFieldT: 0.6,
              currentA: 2.5,
            })
          }
          className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
        >
          正离子反转
        </button>
        <button
          type="button"
          onClick={() =>
            onDemoPreset({
              magneticDir: config.magneticDir === 'down' ? 'up' : 'down',
            })
          }
          className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        >
          反向磁场
        </button>
      </div>
    </div>
  );
};
