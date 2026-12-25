import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { CameraPresetConfig } from '../types';

interface BottomStageBarProps {
  presets: CameraPresetConfig[];
  activePreset: string;
  focusMode: boolean;
  onSelectPreset: (presetId: string) => void;
  onToggleFocus: () => void;
  centerSlot?: React.ReactNode;
}

export const BottomStageBar: React.FC<BottomStageBarProps> = ({
  presets,
  activePreset,
  focusMode,
  onSelectPreset,
  onToggleFocus,
  centerSlot,
}) => {
  const cameraPill = (
    <div className="liquid-glass pointer-events-auto flex items-center gap-0.5 rounded-full p-1">
      {presets.map((p) => {
        const active = activePreset === p.id;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelectPreset(p.id)}
            className={`rounded-full px-3 sm:px-3.5 py-1.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 cursor-pointer ${
              active
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {p.label}
          </button>
        );
      })}
    </div>
  );

  const focusBtn = (
    <button
      type="button"
      onClick={onToggleFocus}
      title={focusMode ? '显示文字与控制栏' : '隐藏文字与控制栏'}
      aria-label={focusMode ? '显示文字与控制栏' : '隐藏文字与控制栏'}
      className={`pointer-events-auto flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full transition-all duration-200 active:scale-95 cursor-pointer ${
        focusMode
          ? 'bg-slate-900/90 text-white shadow-lg backdrop-blur-xl'
          : 'liquid-glass text-slate-700 hover:text-slate-950'
      }`}
    >
      {focusMode ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
    </button>
  );

  return (
    <div
      className="pointer-events-none fixed inset-x-3 sm:inset-x-6 bottom-3 sm:bottom-5 z-20"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* Desktop (>= 1024px): Classic single horizontal floating row */}
      <div className="hidden lg:flex items-center justify-between gap-4">
        {cameraPill}
        {centerSlot && !focusMode && (
          <div className="pointer-events-auto">{centerSlot}</div>
        )}
        {focusBtn}
      </div>

      {/* Tablet & Mobile (< 1024px): Clean stacked floating glass layout */}
      <div className="flex lg:hidden flex-col items-center gap-2.5">
        <div className="flex w-full max-w-[680px] items-center justify-between gap-2">
          {cameraPill}
          {focusBtn}
        </div>
        {centerSlot && !focusMode && (
          <div className="pointer-events-auto w-full max-w-[680px]">{centerSlot}</div>
        )}
      </div>
    </div>
  );
};
