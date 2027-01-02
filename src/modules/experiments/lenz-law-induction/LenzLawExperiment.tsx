import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  NotebookPen,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { DataSheet } from './components/DataSheet';
import { LenzMiniChart } from './components/LenzMiniChart';
import { ParamsSheet } from './components/ParamsSheet';
import { LenzLawLabels, LenzLawScene } from './LenzLawScene';
import { evaluateLenzState, MAGNET_Y_DEFAULT } from './physics';
import {
  INITIAL_LENZ_CONFIG,
  LENZ_CAMERA_PRESETS,
  LenzCameraPresetId,
  LenzLawConfig,
  LenzTelemetry,
  MagnetPolarity,
} from './types';

const INITIAL_TELEMETRY = evaluateLenzState(
  INITIAL_LENZ_CONFIG,
  MAGNET_Y_DEFAULT,
  0,
  'idle',
  [{ t: 0, fluxMwb: 0, currentMa: 0 }]
);

interface LenzLawExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const LenzLawExperiment: React.FC<LenzLawExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LenzLawScene | null>(null);

  // 60fps imperative 3D floating DOM labels
  const magnetLabelRef = useRef<HTMLDivElement | null>(null);
  const coilLabelRef = useRef<HTMLDivElement | null>(null);
  const galvoLabelRef = useRef<HTMLDivElement | null>(null);
  const bOrigLabelRef = useRef<HTMLDivElement | null>(null);
  const bIndLabelRef = useRef<HTMLDivElement | null>(null);
  const forceLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<LenzLawConfig>(INITIAL_LENZ_CONFIG);
  const [telemetry, setTelemetry] = useState<LenzTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<LenzCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new LenzLawScene(container, INITIAL_LENZ_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onLabels: (labels: LenzLawLabels) => {
        applyProjectedStyle(magnetLabelRef.current, labels.magnetLabel);
        applyProjectedStyle(coilLabelRef.current, labels.coilLabel);
        applyProjectedStyle(galvoLabelRef.current, labels.galvoLabel);
        applyProjectedStyle(bOrigLabelRef.current, labels.bOrigLabel);
        applyProjectedStyle(bIndLabelRef.current, labels.bIndLabel);
        applyProjectedStyle(forceLabelRef.current, labels.forceLabel);
      },
    });

    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  const firstMountRef = useRef(true);
  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    sceneRef.current?.updateConfig(config);
  }, [config]);

  const handlePatchConfig = useCallback((patch: Partial<LenzLawConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleApplyPreset = useCallback((patch: Partial<LenzLawConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleFlipPolarity = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      polarity: (prev.polarity === 1 ? -1 : 1) as MagnetPolarity,
    }));
  }, []);

  const handleAutoInsert = useCallback(() => {
    sceneRef.current?.triggerAutoInsert();
  }, []);

  const handleAutoExtract = useCallback(() => {
    sceneRef.current?.triggerAutoExtract();
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as LenzCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_LENZ_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
    sceneRef.current?.resetAll();
  }, []);

  const magnetTagText = config.polarity === 1 ? 'N 极朝下' : 'S 极朝下';
  const coilTagText =
    telemetry.coilTopPole === 'N'
      ? '螺线管 上端等效 N 极'
      : telemetry.coilTopPole === 'S'
        ? '螺线管 上端等效 S 极'
        : `螺线管 N = ${config.turns} 匝`;

  const galvoTagText = `G ${telemetry.currentMa > 0 ? '+' : ''}${telemetry.currentMa.toFixed(1)} mA`;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Floating Labels (hidden only when focusMode is active) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={magnetLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold opacity-0 ${
            config.polarity === 1 ? 'text-rose-700' : 'text-blue-700'
          }`}
        >
          条形磁铁 {magnetTagText}
        </div>

        <div
          ref={coilLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${
            telemetry.coilTopPole === 'N'
              ? 'text-rose-700'
              : telemetry.coilTopPole === 'S'
                ? 'text-blue-700'
                : 'text-slate-700'
          }`}
        >
          {coilTagText}
        </div>

        <div
          ref={galvoLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${
            telemetry.currentMa > 0.35
              ? 'text-rose-700'
              : telemetry.currentMa < -0.35
                ? 'text-emerald-700'
                : 'text-slate-700'
          }`}
        >
          {galvoTagText}
        </div>

        <div
          ref={bOrigLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold opacity-0 ${
            telemetry.bOrigDir === -1 ? 'text-rose-600' : 'text-blue-600'
          }`}
        >
          B原 {telemetry.bOrigDir === -1 ? '↓' : '↑'}
        </div>

        <div
          ref={bIndLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          B感 {telemetry.bIndDir === 1 ? '↑' : '↓'} ({telemetry.verdict === 'oppose' ? '增反' : '减同'})
        </div>

        <div
          ref={forceLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-500/95 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          {telemetry.forceDir === 1 ? 'F磁 ↑ 来拒' : 'F磁 ↓ 去留'}
        </div>
      </div>

      {/* Always-Visible Desktop Left Mini Chart (Φ-t & I-t + Instant Lenz Verdict) */}
      <div className="liquid-glass-sheet pointer-events-auto fixed left-6 top-[72px] z-20 hidden w-[252px] rounded-[22px] p-3 lg:block">
        <LenzMiniChart telemetry={telemetry} compact />
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Polarity Segmented Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { value: 1 as MagnetPolarity, label: 'N 极朝下' },
                { value: -1 as MagnetPolarity, label: 'S 极朝下' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handlePatchConfig({ polarity: opt.value })}
                className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                  config.polarity === opt.value
                    ? 'liquid-glass-active font-semibold text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'notes'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <NotebookPen className="hidden sm:block h-3.5 w-3.5" />
            笔记
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'data' ? 'none' : 'data'))}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'data'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <BarChart3 className="hidden sm:block h-3.5 w-3.5" />
            数据
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'params' ? 'none' : 'params'))}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'params'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <SlidersHorizontal className="hidden sm:block h-3.5 w-3.5" />
            参数
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="重置"
            aria-label="重置"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* On-Demand Liquid Glass Popovers */}
        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="lenz-law-induction"
            moduleTitle="楞次定律与线圈插拔实验"
            onClose={() => setActivePopover('none')}
          />
        )}

        {activePopover === 'data' && (
          <DataSheet
            config={config}
            telemetry={telemetry}
            onClose={() => setActivePopover('none')}
          />
        )}

        {activePopover === 'params' && (
          <ParamsSheet
            config={config}
            onPatchConfig={handlePatchConfig}
            onApplyPreset={handleApplyPreset}
            onClose={() => setActivePopover('none')}
          />
        )}
      </div>

      {/* Bottom Stage Bar with Quick Action Dock */}
      <BottomStageBar
        presets={LENZ_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <div className="liquid-glass flex items-center justify-center gap-1.5 rounded-full p-1">
            <button
              type="button"
              onClick={handleAutoInsert}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] sm:text-[12.5px] font-medium transition active:scale-95 cursor-pointer ${
                telemetry.autoMode === 'insert'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
              }`}
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              自动插入
            </button>

            <button
              type="button"
              onClick={handleAutoExtract}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] sm:text-[12.5px] font-medium transition active:scale-95 cursor-pointer ${
                telemetry.autoMode === 'extract'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
              }`}
            >
              <ArrowUpFromLine className="h-3.5 w-3.5" />
              自动拔出
            </button>

            <button
              type="button"
              onClick={handleFlipPolarity}
              className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] sm:text-[12.5px] font-medium text-slate-700 transition hover:bg-white/70 hover:text-slate-950 active:scale-95 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              翻转磁极 (N/S)
            </button>
          </div>
        }
      />
    </div>
  );
};
