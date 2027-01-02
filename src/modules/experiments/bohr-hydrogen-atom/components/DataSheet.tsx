import React from 'react';
import { X } from 'lucide-react';
import {
  getGroupMaxSpectrumLines,
  getSingleMaxSpectrumLines,
  LEVEL_TABLE,
} from '../physics';
import { BohrSimState, EnergyLevelN } from '../types';
import { EnergyLevelDiagram } from './EnergyLevelDiagram';

interface DataSheetProps {
  state: BohrSimState;
  onSelectLevel: (target: EnergyLevelN | 'inf') => void;
  onClose: () => void;
}

export const DataSheet: React.FC<DataSheetProps> = ({
  state,
  onSelectLevel,
  onClose,
}) => {
  const info = LEVEL_TABLE[state.currentN];
  const groupLines = getGroupMaxSpectrumLines(state.currentN);
  const singleLines = getSingleMaxSpectrumLines(state.currentN);
  const tr = state.lastTransition;

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[384px] sm:w-[368px] max-h-[calc(100dvh-116px)] flex-col overflow-hidden rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex shrink-0 items-center justify-between">
        <div>
          <div className="text-[15px] font-semibold tracking-tight text-slate-900">
            能级与轨道数据
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-slate-500">
            {state.ionized ? '电子已电离（自由态）' : `n = ${info.n} ${info.stateLabel}`}
          </div>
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

      <div className="lab-scroll flex-1 space-y-3 overflow-y-auto pr-0.5">
        {/* Mobile-only Interactive Energy Level Diagram */}
        <div className="sm:hidden">
          <EnergyLevelDiagram
            currentN={state.currentN}
            ionized={state.ionized}
            hoveredN={state.hoveredN}
            lastTransition={state.lastTransition}
            onSelectLevel={onSelectLevel}
          />
        </div>

        {/* Primary Visual Focus: Current Energy En */}
        <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
          <div className="flex items-baseline justify-between">
            <span className="text-[11.5px] font-medium text-slate-500">
              当前能级能量 En = E₁ / n²
            </span>
            <span className="text-[11px] font-medium text-slate-400 tabular-nums">
              {state.ionized ? 'n = ∞' : `n = ${info.n}`}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[30px] font-semibold tracking-tight text-slate-900 tabular-nums">
              {state.ionized ? '0.00' : info.energyEv.toFixed(2)}
            </span>
            <span className="text-[13px] font-medium text-slate-500">eV</span>
            {!state.ionized && (
              <span className="ml-auto text-[11.5px] font-medium text-violet-700 tabular-nums">
                电离能 {Math.abs(info.energyEv).toFixed(2)} eV
              </span>
            )}
          </div>

          {!state.ionized && (
            <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-900/[0.06] pt-2.5 text-[11.5px] tabular-nums">
              <div>
                <div className="text-slate-400">电子动能 Ek（随 n 减小）</div>
                <div className="mt-0.5 font-semibold text-blue-700">
                  +{info.kineticEv.toFixed(2)} eV
                </div>
              </div>
              <div>
                <div className="text-slate-400">电势能 Ep（随 n 增大）</div>
                <div className="mt-0.5 font-semibold text-rose-700">
                  {info.potentialEv.toFixed(2)} eV
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Orbit Kinematics */}
        {!state.ionized && (
          <div className="rounded-[20px] bg-white/65 p-3.5 ring-1 ring-white/85">
            <div className="mb-2 text-[11.5px] font-medium text-slate-500">
              轨道参量（相对基态）
            </div>
            <div className="grid grid-cols-3 gap-2 text-[11.5px] tabular-nums">
              <div className="rounded-xl bg-slate-900/[0.03] px-2.5 py-2">
                <div className="text-[10.5px] text-slate-400">轨道半径 rn</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {info.radiusRatio} r₁
                </div>
                <div className="text-[10px] text-slate-500">
                  {info.radiusNm.toFixed(3)} nm
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/[0.03] px-2.5 py-2">
                <div className="text-[10.5px] text-slate-400">速率 vn / v₁</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {info.n === 1 ? '1' : `1 / ${info.n}`}
                </div>
                <div className="text-[10px] text-slate-500">
                  {(info.speedRatio * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/[0.03] px-2.5 py-2">
                <div className="text-[10.5px] text-slate-400">周期 Tn / T₁</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {info.periodRatio}
                </div>
                <div className="text-[10px] text-slate-500">n³ 倍</div>
              </div>
            </div>
            <div className="mt-2 text-[10.5px] leading-relaxed text-slate-500">
              图中 3D 轨道间距为示意，便于观察各能级；实际半径按 rₙ = n²r₁ 增大。
            </div>
          </div>
        )}

        {/* Latest Transition Readout */}
        {tr && (
          <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="font-medium text-slate-500">
                最近跃迁 n = {tr.fromN} → {tr.toN === 'inf' ? '∞' : tr.toN}
              </span>
              <span className="font-semibold" style={{ color: tr.colorHex }}>
                {tr.direction === 'emission'
                  ? '辐射光子'
                  : tr.direction === 'ionization'
                    ? '吸收电离'
                    : '吸收光子'}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-2 text-[12px] tabular-nums">
              <div>
                <div className="text-[10.5px] text-slate-400">光子能量 hν</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {tr.deltaE.toFixed(2)} eV
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-slate-400">波长 λ</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {Math.round(tr.wavelengthNm)} nm
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-slate-400">谱线归属</div>
                <div className="mt-0.5 font-semibold" style={{ color: tr.colorHex }}>
                  {tr.seriesName} {tr.lineName}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Group vs Single Hydrogen Atom Spectrum Line Counter */}
        <div className="rounded-[20px] bg-white/65 p-3.5 ring-1 ring-white/85">
          <div className="mb-2 flex items-center justify-between text-[11.5px] font-medium text-slate-500">
            <span>向低能级跃迁最多发光种数</span>
            <span className="tabular-nums text-slate-400">当前 n = {info.n}</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-[12px] tabular-nums">
            <div className="rounded-xl bg-blue-50/80 px-3 py-2 ring-1 ring-blue-200/70">
              <div className="text-[10.5px] text-blue-700">一群氢原子 Cₙ²</div>
              <div className="mt-0.5 text-[20px] font-semibold text-blue-950">
                {groupLines} 种
              </div>
              <div className="text-[10px] text-blue-600">n(n - 1) / 2</div>
            </div>
            <div className="rounded-xl bg-slate-900/[0.04] px-3 py-2 ring-1 ring-slate-900/[0.07]">
              <div className="text-[10.5px] text-slate-600">一个氢原子 n - 1</div>
              <div className="mt-0.5 text-[20px] font-semibold text-slate-900">
                {singleLines} 种
              </div>
              <div className="text-[10px] text-slate-500">逐级跃迁最多</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
