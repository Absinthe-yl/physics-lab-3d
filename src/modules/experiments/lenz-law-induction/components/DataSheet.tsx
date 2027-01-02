import React from 'react';
import { X } from 'lucide-react';
import { LenzLawConfig, LenzTelemetry } from '../types';
import { LenzMiniChart } from './LenzMiniChart';

interface DataSheetProps {
  config: LenzLawConfig;
  telemetry: LenzTelemetry;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  config,
  telemetry,
  onClose,
}) => {
  const bOrigText = telemetry.bOrigDir === -1 ? '竖直向下 ↓' : '竖直向上 ↑';
  const bIndText =
    telemetry.bIndDir === 1
      ? '竖直向上 ↑'
      : telemetry.bIndDir === -1
        ? '竖直向下 ↓'
        : '无感应磁场';

  const poleText =
    telemetry.coilTopPole === 'N'
      ? '等效 N 极'
      : telemetry.coilTopPole === 'S'
        ? '等效 S 极'
        : '无等效磁极';

  const forceText =
    telemetry.forceDir === 1
      ? '向上斥力 (来拒)'
      : telemetry.forceDir === -1
        ? '向下引力 (去留)'
        : '无磁力阻碍';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[356px] sm:w-[344px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[14.5px] font-semibold tracking-tight text-slate-900">
          电磁感应实时数据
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

      {/* Primary Hero Readouts */}
      <div className="mb-3 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-white/75 px-3.5 py-2.5 ring-1 ring-white/90">
          <div className="text-[11px] font-medium text-slate-500">感应电流 I</div>
          <div
            className={`mt-0.5 text-[22px] font-bold tracking-tight tabular-nums ${
              telemetry.currentMa > 0.35
                ? 'text-rose-600'
                : telemetry.currentMa < -0.35
                  ? 'text-emerald-600'
                  : 'text-slate-900'
            }`}
          >
            {telemetry.currentMa > 0 ? '+' : ''}
            {telemetry.currentMa.toFixed(1)}
            <span className="ml-1 text-[12px] font-medium text-slate-400">mA</span>
          </div>
        </div>

        <div className="rounded-2xl bg-white/75 px-3.5 py-2.5 ring-1 ring-white/90">
          <div className="text-[11px] font-medium text-slate-500">感应电动势 E</div>
          <div className="mt-0.5 text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
            {telemetry.emfV > 0 ? '+' : ''}
            {telemetry.emfV.toFixed(2)}
            <span className="ml-1 text-[12px] font-medium text-slate-400">V</span>
          </div>
        </div>
      </div>

      {/* Live Φ-t & I-t Chart */}
      <div className="mb-3">
        <LenzMiniChart telemetry={telemetry} compact={false} />
      </div>

      {/* Secondary Structured Readings */}
      <div className="space-y-1.5 rounded-2xl bg-white/65 px-3.5 py-3 text-[12px] ring-1 ring-white/85">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">单匝磁通量 Φ</span>
          <span className="font-semibold text-blue-700 tabular-nums">
            {telemetry.fluxMwb >= 0 ? '+' : ''}
            {telemetry.fluxMwb.toFixed(3)} mWb
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">磁通变化率 ΔΦ / Δt</span>
          <span className="font-semibold text-slate-800 tabular-nums">
            {telemetry.dFluxDtMwbPerS >= 0 ? '+' : ''}
            {telemetry.dFluxDtMwbPerS.toFixed(2)} mWb/s
          </span>
        </div>
        <div className="my-1.5 h-px bg-slate-900/[0.06]" />
        <div className="flex items-center justify-between">
          <span className="text-slate-500">原磁场 B原</span>
          <span className="font-semibold text-slate-800">{bOrigText}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">感应磁场 B感</span>
          <span className="font-semibold text-emerald-700">{bIndText}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">线圈上端磁极</span>
          <span className="font-semibold text-slate-800">{poleText}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">相对运动阻碍</span>
          <span className="font-semibold text-amber-700">{forceText}</span>
        </div>
      </div>

      {/* Concise Law Summary */}
      <div className="mt-2.5 flex items-center justify-between rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11.5px] font-medium text-slate-600 tabular-nums">
        <span>E = N ΔΦ / Δt</span>
        <span>
          N = {config.turns} 匝 R = {config.resistanceOhm} Ω
        </span>
      </div>
    </div>
  );
};
