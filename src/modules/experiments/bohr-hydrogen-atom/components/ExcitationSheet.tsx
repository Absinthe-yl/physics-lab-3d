import React from 'react';
import { Sparkles, X, Zap } from 'lucide-react';
import { SegmentedControl } from '../../../../core/ui/SegmentedControl';
import {
  getGroupMaxSpectrumLines,
  getQuickEnergyChips,
  getSingleMaxSpectrumLines,
  LEVEL_TABLE,
} from '../physics';
import { EnergyLevelN, ExcitationMode, ExcitationResult } from '../types';

interface ExcitationSheetProps {
  currentN: EnergyLevelN;
  ionized: boolean;
  mode: ExcitationMode;
  inputEv: number;
  lastResult: ExcitationResult | null;
  onModeChange: (mode: ExcitationMode) => void;
  onInputEvChange: (ev: number) => void;
  onFire: () => void;
  onClose: () => void;
}

export const ExcitationSheet: React.FC<ExcitationSheetProps> = ({
  currentN,
  ionized,
  mode,
  inputEv,
  lastResult,
  onModeChange,
  onInputEvChange,
  onFire,
  onClose,
}) => {
  const effectiveN: EnergyLevelN = ionized ? 1 : currentN;
  const chips = getQuickEnergyChips(effectiveN);
  const info = LEVEL_TABLE[effectiveN];
  const groupLines = getGroupMaxSpectrumLines(currentN);
  const singleLines = getSingleMaxSpectrumLines(currentN);

  const isSuccess =
    lastResult &&
    (lastResult.outcome === 'absorbed' ||
      lastResult.outcome === 'excited' ||
      lastResult.outcome === 'ionized');

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[368px] sm:w-[348px] max-h-[calc(100dvh-116px)] flex-col overflow-hidden rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      {/* Header */}
      <div className="mb-3 flex shrink-0 items-center justify-between">
        <div>
          <div className="text-[15px] font-semibold tracking-tight text-slate-900">
            激发实验
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-slate-500">
            {ionized
              ? '已电离（发射将先复位至基态 n = 1）'
              : `当前初态 n = ${info.n}  E = ${info.energyEv.toFixed(2)} eV`}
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

      <div className="lab-scroll flex-1 space-y-3.5 overflow-y-auto pr-0.5">
        {/* Photon Absorption vs Electron Collision Segmented Toggle */}
        <div className="w-full [&>div]:w-full">
          <SegmentedControl<ExcitationMode>
            options={[
              { value: 'photon', label: '光子吸收' },
              { value: 'electron', label: '电子碰撞' },
            ]}
            value={mode}
            onChange={onModeChange}
          />
        </div>

        {/* Incident Energy Slider */}
        <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
          <div className="mb-1.5 flex items-baseline justify-between">
            <span className="text-[12px] font-medium text-slate-600">
              {mode === 'photon' ? '入射光子能量 E入' : '入射电子动能 E入'}
            </span>
            <span className="text-[20px] font-semibold tracking-tight text-slate-900 tabular-nums">
              {inputEv.toFixed(2)}{' '}
              <span className="text-[12px] font-medium text-slate-500">eV</span>
            </span>
          </div>

          <input
            type="range"
            className="ios-slider w-full"
            min={0.5}
            max={15.0}
            step={0.01}
            value={inputEv}
            onChange={(e) => onInputEvChange(parseFloat(e.target.value))}
          />

          <div className="mt-1 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
            <span>0.50 eV</span>
            <span>7.50 eV</span>
            <span>15.00 eV</span>
          </div>

          {/* Quick Energy Presets */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {chips.map((chip) => {
              const active = Math.abs(inputEv - chip.energyEv) < 0.02;
              return (
                <button
                  key={`${chip.label}-${chip.hint}`}
                  type="button"
                  onClick={() => onInputEvChange(chip.energyEv)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer tabular-nums ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-900/[0.05] text-slate-700 hover:bg-slate-900/[0.11]'
                  }`}
                >
                  {chip.label} {chip.hint}
                </button>
              );
            })}
          </div>

          {/* Fire Action Button */}
          <button
            type="button"
            onClick={onFire}
            className={`mt-3.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold text-white shadow-sm transition active:scale-[0.98] cursor-pointer ${
              mode === 'photon'
                ? 'bg-blue-600 hover:bg-blue-700'
                : 'bg-amber-600 hover:bg-amber-700'
            }`}
          >
            {mode === 'photon' ? (
              <>
                <Sparkles className="h-4 w-4" />
                发射光子
              </>
            ) : (
              <>
                <Zap className="h-4 w-4" />
                发射电子碰撞
              </>
            )}
          </button>
        </div>

        {/* Live Outcome Card */}
        {lastResult && (
          <div
            className={`rounded-[20px] p-3.5 ring-1 ${
              isSuccess
                ? 'bg-emerald-50/85 ring-emerald-200/80 text-emerald-950'
                : 'bg-rose-50/85 ring-rose-200/80 text-rose-950'
            }`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13.5px] font-semibold">{lastResult.headline}</span>
              <span className="text-[11px] font-medium opacity-75 tabular-nums">
                E入 = {lastResult.inputEv.toFixed(2)} eV
              </span>
            </div>
            <div className="mt-1 text-[12px] leading-relaxed opacity-90 tabular-nums">
              {lastResult.detail}
            </div>
          </div>
        )}

        {/* Spectrum Line Counter Summary */}
        <div className="rounded-[18px] bg-white/60 px-3.5 py-2.5 ring-1 ring-white/85 flex items-center justify-between text-[11.5px] tabular-nums">
          <span className="text-slate-600">
            一群 Cₙ² = <strong className="font-semibold text-slate-900">{groupLines}</strong> 种
          </span>
          <span className="h-3 w-[1px] bg-slate-900/10" />
          <span className="text-slate-600">
            一个 n - 1 = <strong className="font-semibold text-slate-900">{singleLines}</strong> 种
          </span>
        </div>
      </div>
    </div>
  );
};
