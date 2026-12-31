import React from 'react';
import { X } from 'lucide-react';
import { BungeeConfig, BungeeGraphTab, BungeeTelemetry } from '../types';
import { BungeeGraphSvg } from './BungeeGraphSvg';

interface FourGraphSheetProps {
  config: BungeeConfig;
  telemetry: BungeeTelemetry;
  onScrubDepth: (xM: number) => void;
  onClose: () => void;
}

const FOUR_PANELS: { id: BungeeGraphTab; title: string; colorClass: string }[] = [
  { id: 'a', title: '加速度大小 |a|-x', colorClass: 'text-rose-700' },
  { id: 'Ek', title: '动能 Ek-x', colorClass: 'text-blue-700' },
  { id: 'Ep', title: '重力势能 Ep-x', colorClass: 'text-emerald-700' },
  { id: 'E', title: '球机械能 E-x', colorClass: 'text-amber-700' },
];

export const FourGraphSheet: React.FC<FourGraphSheetProps> = ({
  config,
  telemetry,
  onScrubDepth,
  onClose,
}) => {
  const { metrics } = telemetry;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[396px] sm:w-[392px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <span className="text-[15px] font-semibold tracking-tight">
            四图实时联动
          </span>
          <span className="ml-2 text-[11.5px] font-medium text-slate-500">
            {telemetry.phaseLabel}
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

      {/* Primary Live Kinematics & Force Readout */}
      <div className="mb-3.5 rounded-[20px] bg-white/68 p-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] tabular-nums">
        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="text-[11px] font-medium text-slate-500">下落深度 x</div>
            <div className="mt-1 flex items-baseline gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.x.toFixed(2)}
              </span>
              <span className="text-[10.5px] font-medium text-slate-400">m</span>
            </div>
          </div>

          <div className="border-x border-slate-900/[0.08] px-2">
            <div className="text-[11px] font-medium text-blue-700">速率 v</div>
            <div className="mt-1 flex items-baseline gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.speed.toFixed(2)}
              </span>
              <span className="text-[10.5px] font-medium text-slate-400">m/s</span>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium text-rose-700">加速度 |a|</div>
            <div className="mt-1 flex items-baseline justify-end gap-0.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-slate-900">
                {telemetry.aMag.toFixed(1)}
              </span>
              <span className="text-[10.5px] font-medium text-slate-400">m/s²</span>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-slate-900/[0.07] pt-2 text-[11.5px] text-slate-600">
          <span>mg = {telemetry.mg.toFixed(1)} N</span>
          <span className="font-semibold text-amber-700">
            F弹 = {telemetry.fElastic.toFixed(1)} N
          </span>
        </div>
      </div>

      {/* Full 2x2 Four-Graph Panel */}
      <div className="mb-3 grid grid-cols-2 gap-2.5">
        {FOUR_PANELS.map((panel) => {
          const valStr =
            panel.id === 'a'
              ? `${telemetry.aMag.toFixed(1)} m/s²`
              : panel.id === 'Ek'
                ? `${telemetry.ek.toFixed(1)} J`
                : panel.id === 'Ep'
                  ? `${telemetry.ep.toFixed(1)} J`
                  : `${telemetry.eTotal.toFixed(1)} J`;
          return (
            <div
              key={panel.id}
              className="rounded-[18px] bg-white/62 p-2.5 ring-1 ring-white/80"
            >
              <div className="mb-1 flex items-center justify-between text-[10.5px] tabular-nums">
                <span className={`font-semibold ${panel.colorClass}`}>
                  {panel.title}
                </span>
                <span className="font-medium text-slate-600">{valStr}</span>
              </div>
              <BungeeGraphSvg
                tab={panel.id}
                config={config}
                telemetry={telemetry}
                onScrubDepth={onScrubDepth}
              />
            </div>
          );
        })}
      </div>

      {/* Critical States Comparison Strip */}
      <div className="rounded-[18px] bg-white/58 p-3 ring-1 ring-white/75 text-[11px] tabular-nums space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-medium text-amber-700">绳绷直 l₀</span>
          <span className="text-slate-700">
            x = {metrics.l0.toFixed(2)} m   v₁ = {metrics.v1.toFixed(2)} m/s
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-medium text-emerald-700">速度最大 a = 0</span>
          <span className="text-slate-700">
            x平衡 = {metrics.xEq.toFixed(2)} m   v最大 = {metrics.vMax.toFixed(2)} m/s
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-medium text-rose-700">最低点 v = 0</span>
          <span className="text-slate-700">
            x最底 = {metrics.xBottom.toFixed(2)} m   a最底 = {metrics.aBottom.toFixed(1)} m/s²
          </span>
        </div>
      </div>
    </div>
  );
};
