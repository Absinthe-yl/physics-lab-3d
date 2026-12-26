import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { buildSolutionSummary } from '../physics';
import {
  SINGLE_ROD_MODE_LABELS,
  SingleRodConfig,
  SingleRodSnapshot,
} from '../types';

interface TelemetrySheetProps {
  config: SingleRodConfig;
  snapshot: SingleRodSnapshot;
  onClose: () => void;
}

export const TelemetrySheet: React.FC<TelemetrySheetProps> = ({
  config,
  snapshot,
  onClose,
}) => {
  const summary = useMemo(() => buildSolutionSummary(config, 72), [config]);

  const padL = 28;
  const padR = 10;
  const padT = 10;
  const padB = 20;
  const plotW = 268 - padL - padR;
  const plotH = 136 - padT - padB;

  const toX = (t: number) => padL + (t / Math.max(summary.duration, 0.01)) * plotW;
  const toY = (v: number) =>
    padT + plotH - (Math.min(Math.max(v, 0), summary.vMax) / Math.max(summary.vMax, 0.1)) * plotH;

  const pathV = summary.samples
    .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(s.t).toFixed(1)} ${toY(s.v).toFixed(1)}`)
    .join(' ');

  const cursorX = toX(snapshot.t);
  const cursorY = toY(snapshot.v);

  const isResistor = config.mode === 'resistor';
  const isCapForce = config.mode === 'capacitor-force';
  const isCapDischarge = config.mode === 'capacitor-discharge';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[356px] sm:w-[348px] max-h-[calc(100dvh-146px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">数据与图像</span>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-900/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            {SINGLE_ROD_MODE_LABELS[config.mode]}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Primary Live Readouts (v, I, x, q / U_C) */}
      <div className="mb-3 grid grid-cols-2 gap-2 tabular-nums">
        <div className="rounded-[18px] bg-white/64 px-3.5 py-2.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          <div className="text-[11px] font-medium text-rose-700">瞬时速度 v</div>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-[21px] font-semibold leading-none tracking-tight text-slate-900">
              {snapshot.v.toFixed(2)}
            </span>
            <span className="text-[11px] text-slate-500">m/s</span>
          </div>
          <div className="mt-1 text-[10.5px] text-slate-400">
            a = {snapshot.a.toFixed(2)} m/s²
          </div>
        </div>

        <div className="rounded-[18px] bg-white/64 px-3.5 py-2.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          <div className="text-[11px] font-medium text-amber-700">回路电流 I</div>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-[21px] font-semibold leading-none tracking-tight text-slate-900">
              {Math.abs(snapshot.currentA).toFixed(2)}
            </span>
            <span className="text-[11px] text-slate-500">A</span>
          </div>
          <div className="mt-1 text-[10.5px] text-slate-400">
            F<sub className="text-[9px]">安</sub> {Math.abs(snapshot.ampereN).toFixed(2)} N
          </div>
        </div>

        <div className="rounded-[18px] bg-white/60 px-3.5 py-2 ring-1 ring-white/80">
          <div className="text-[11px] font-medium text-slate-500">位移 x</div>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-[17px] font-semibold text-slate-900">
              {snapshot.x.toFixed(2)}
            </span>
            <span className="text-[11px] text-slate-500">m</span>
          </div>
        </div>

        <div className="rounded-[18px] bg-white/60 px-3.5 py-2 ring-1 ring-white/80">
          <div className="text-[11px] font-medium text-sky-700">
            {isResistor ? '累计电荷量 q' : '电容电压 U_C'}
          </div>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-[17px] font-semibold text-slate-900">
              {isResistor ? snapshot.chargeC.toFixed(2) : snapshot.capVoltageV.toFixed(2)}
            </span>
            <span className="text-[11px] text-slate-500">{isResistor ? 'C' : 'V'}</span>
          </div>
        </div>
      </div>

      {/* Live v-t Curve */}
      <div className="mb-3 rounded-[20px] bg-white/55 p-3.5 ring-1 ring-white/80">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-semibold text-rose-700">v - t 曲线</span>
          <span className="tabular-nums">t = {snapshot.t.toFixed(2)} s</span>
        </div>

        <svg viewBox="0 0 268 136" className="w-full overflow-visible">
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

          {/* Steady-state asymptote for discharge mode */}
          {isCapDischarge && (
            <line
              x1={padL}
              y1={toY(summary.vSteady)}
              x2={padL + plotW}
              y2={toY(summary.vSteady)}
              stroke="#0284c7"
              strokeWidth="1.1"
              strokeDasharray="3 3"
              opacity="0.6"
            />
          )}

          {/* Velocity curve */}
          <path d={pathV} fill="none" stroke="#be123c" strokeWidth="2.1" strokeLinecap="round" />

          {/* Current time cursor */}
          <line
            x1={cursorX}
            y1={padT}
            x2={cursorX}
            y2={padT + plotH}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="1.2"
            strokeDasharray="3 2"
          />
          <circle
            cx={cursorX}
            cy={cursorY}
            r={3.8}
            fill="#be123c"
            stroke="#ffffff"
            strokeWidth="1.5"
          />

          <text x={padL - 5} y={padT + plotH + 3} textAnchor="end" fontSize="9" fill="#64748b">
            0
          </text>
          <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="#64748b">
            {summary.vMax.toFixed(1)}
          </text>
          <text x={padL + plotW} y={padT + plotH + 14} textAnchor="end" fontSize="9" fill="#64748b">
            {summary.duration.toFixed(1)} s
          </text>
        </svg>
      </div>

      {/* Exact Analytical Formula Verification */}
      <div className="space-y-1.5 rounded-2xl bg-white/55 px-3.5 py-2.5 text-[11.5px] ring-1 ring-white/80 tabular-nums">
        {isResistor && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">最大位移 x_max = mv₀R/(B²L²)</span>
              <span className="font-semibold text-slate-800">{snapshot.xMax.toFixed(2)} m</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">总电荷量 q_max = mv₀/(BL)</span>
              <span className="font-semibold text-slate-800">{snapshot.qMax.toFixed(2)} C</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">焦耳热 Q = ½m(v₀² - v²)</span>
              <span className="font-semibold text-amber-700">{snapshot.heatJ.toFixed(2)} J</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-900/[0.06] pt-1.5">
              <span className="text-slate-500">时间常数 τ = mR/(B²L²)</span>
              <span className="font-semibold text-emerald-700">{snapshot.tau.toFixed(2)} s</span>
            </div>
          </>
        )}

        {isCapForce && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">恒定加速度 a = F/(m+B²L²C)</span>
              <span className="font-semibold text-emerald-700">
                {snapshot.aConst.toFixed(2)} m/s²
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">恒定充电电流 I = CBLa</span>
              <span className="font-semibold text-amber-700">{snapshot.iConst.toFixed(2)} A</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">动能 E_k / 电场能 E_C</span>
              <span className="font-medium text-slate-800">
                {snapshot.kineticJ.toFixed(2)} J / {snapshot.capEnergyJ.toFixed(2)} J
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-900/[0.06] pt-1.5">
              <span className="text-slate-500">功能验证 W_F = E_k + E_C</span>
              <span className="font-semibold text-emerald-700">
                {snapshot.workExtJ.toFixed(2)} J = {(snapshot.kineticJ + snapshot.capEnergyJ).toFixed(2)} J
              </span>
            </div>
          </>
        )}

        {isCapDischarge && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">稳态速度 v_m = BLCE/(m+B²L²C)</span>
              <span className="font-semibold text-sky-700">
                {snapshot.vSteady.toFixed(2)} m/s
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">反电动势 BLv / 电容电压 U_C</span>
              <span className="font-medium text-slate-800">
                {snapshot.emf.toFixed(2)} V / {snapshot.capVoltageV.toFixed(2)} V
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">放电电荷 Δq = C(E - U_C)</span>
              <span className="font-semibold text-slate-800">{snapshot.chargeC.toFixed(2)} C</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-900/[0.06] pt-1.5">
              <span className="text-slate-500">动能 E_k / 剩余电场能 E_C</span>
              <span className="font-medium text-emerald-700">
                {snapshot.kineticJ.toFixed(2)} J / {snapshot.capEnergyJ.toFixed(2)} J
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
