import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownUp,
  BarChart3,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { GasPumpLabels, GasPumpScene } from './GasPumpScene';
import { DataSheet } from './components/DataSheet';
import { ParamsSheet } from './components/ParamsSheet';
import { PressureStrokeChart } from './components/PressureStrokeChart';
import { evaluateGasPumpTelemetry } from './physics';
import {
  GAS_PUMP_CAMERA_PRESETS,
  GasPumpCameraPresetId,
  GasPumpConfig,
  GasPumpTelemetry,
  INITIAL_GAS_PUMP_CONFIG,
  MAX_STROKES,
  PumpMode,
} from './types';

const INITIAL_TELEMETRY = evaluateGasPumpTelemetry(
  INITIAL_GAS_PUMP_CONFIG,
  0,
  0,
  false,
  'idle',
  false,
  false,
  false,
  false
);

interface GasPumpExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const GasPumpExperiment: React.FC<GasPumpExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<GasPumpScene | null>(null);

  // 60fps imperative DOM refs for 3D-tracked floating pills (zero React inline opacity)
  const vesselBadgeRef = useRef<HTMLDivElement | null>(null);
  const pumpBadgeRef = useRef<HTMLDivElement | null>(null);
  const k1BadgeRef = useRef<HTMLDivElement | null>(null);
  const k2BadgeRef = useRef<HTMLDivElement | null>(null);
  const handleBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<GasPumpConfig>(INITIAL_GAS_PUMP_CONFIG);
  const [telemetry, setTelemetry] = useState<GasPumpTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<GasPumpCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'params' | 'data'>(
    'none'
  );

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new GasPumpScene(container, INITIAL_GAS_PUMP_CONFIG, {
      onTelemetry: (nextTelemetry) => {
        setTelemetry(nextTelemetry);
      },
      onLabels: (labels: GasPumpLabels) => {
        applyProjectedStyle(vesselBadgeRef.current, labels.vesselBadge);
        applyProjectedStyle(pumpBadgeRef.current, labels.pumpBadge);
        applyProjectedStyle(k1BadgeRef.current, labels.k1Badge);
        applyProjectedStyle(k2BadgeRef.current, labels.k2Badge);
        applyProjectedStyle(handleBadgeRef.current, labels.handleBadge);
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

  const handlePatchConfig = useCallback((patch: Partial<GasPumpConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectMode = useCallback((mode: PumpMode) => {
    setConfig((prev) => (prev.mode === mode ? prev : { ...prev, mode }));
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as GasPumpCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleSingleStroke = useCallback(() => {
    sceneRef.current?.triggerSingleStroke();
  }, []);

  const handleToggleAuto = useCallback(() => {
    sceneRef.current?.toggleAutoPlay();
  }, []);

  const handleResetStrokes = useCallback(() => {
    sceneRef.current?.resetStrokes();
  }, []);

  const handleFullReset = useCallback(() => {
    setConfig(INITIAL_GAS_PUMP_CONFIG);
    setActivePreset('front');
    sceneRef.current?.updateConfig(INITIAL_GAS_PUMP_CONFIG);
    sceneRef.current?.resetStrokes();
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const isInflate = config.mode === 'inflate';
  const atMaxStrokes = telemetry.strokeCount >= MAX_STROKES;
  const showHandleHint =
    !telemetry.isDraggingHandle &&
    !telemetry.isAutoPlaying &&
    telemetry.strokePhase === 'idle' &&
    telemetry.strokeCount === 0;

  // Bottom center Liquid Glass Control Dock
  const controlDock = (
    <div className="liquid-glass flex flex-wrap md:flex-nowrap items-center justify-center gap-2 md:gap-2.5 rounded-[22px] md:rounded-full px-3.5 md:px-4 py-2 text-slate-900">
      {/* Mode Switcher */}
      <div className="flex items-center gap-0.5 rounded-full bg-slate-900/[0.06] p-0.5">
        <button
          type="button"
          onClick={() => handleSelectMode('inflate')}
          className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition cursor-pointer whitespace-nowrap ${
            isInflate
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          打气模式
        </button>
        <button
          type="button"
          onClick={() => handleSelectMode('evacuate')}
          className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition cursor-pointer whitespace-nowrap ${
            !isInflate
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          抽气模式
        </button>
      </div>

      <div className="hidden md:block h-5 w-px shrink-0 bg-slate-900/10" />

      {/* Single Stroke Action */}
      <button
        type="button"
        onClick={handleSingleStroke}
        disabled={atMaxStrokes}
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
          isInflate
            ? 'bg-emerald-600/92 text-white hover:bg-emerald-700'
            : 'bg-sky-600/92 text-white hover:bg-sky-700'
        }`}
      >
        <ArrowDownUp className="h-3.5 w-3.5" />
        {isInflate ? '打气一次' : '抽气一次'}
      </button>

      {/* Auto Continuous Play */}
      <button
        type="button"
        onClick={handleToggleAuto}
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition active:scale-95 cursor-pointer whitespace-nowrap ${
          telemetry.isAutoPlaying
            ? 'bg-slate-900 text-white shadow-xs'
            : 'bg-white/70 text-slate-700 ring-1 ring-slate-900/[0.08] hover:bg-white hover:text-slate-950'
        }`}
      >
        {telemetry.isAutoPlaying ? (
          <>
            <Pause className="h-3.5 w-3.5" />
            暂停演示
          </>
        ) : (
          <>
            <Play className="h-3.5 w-3.5" />
            自动连续演示
          </>
        )}
      </button>

      {/* Reset Strokes to Zero */}
      <button
        type="button"
        onClick={handleResetStrokes}
        className="flex items-center gap-1 rounded-full bg-white/65 px-2.5 py-1.5 text-[12px] font-medium text-slate-600 ring-1 ring-slate-900/[0.08] transition hover:bg-white hover:text-slate-950 active:scale-95 cursor-pointer whitespace-nowrap"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        重置归零
      </button>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* Always-Visible Desktop Mini p - n Chart */}
      <PressureStrokeChart telemetry={telemetry} />

      {/* 3D-Tracked Liquid Glass Mini-Pills (hidden only when focusMode is active) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={vesselBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          容器 V {telemetry.vesselVolumeL.toFixed(1)} L  p {telemetry.livePressureKpa.toFixed(1)} kPa
        </div>

        <div
          ref={pumpBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          气筒 ΔV {telemetry.pumpVolumeL.toFixed(1)} L
        </div>

        <div
          ref={k1BadgeRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md transition-colors opacity-0 ${
            telemetry.k1Open
              ? 'bg-emerald-600/92 text-white'
              : 'liquid-glass text-slate-700'
          }`}
        >
          K₁ 进气阀 {telemetry.k1Open ? '开' : '闭'}
        </div>

        <div
          ref={k2BadgeRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md transition-colors opacity-0 ${
            telemetry.k2Open
              ? 'bg-emerald-600/92 text-white'
              : 'liquid-glass text-slate-700'
          }`}
        >
          K₂ 出气阀 {telemetry.k2Open ? '开' : '闭'}
        </div>

        <div
          ref={handleBadgeRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0 ${
            showHandleHint ? '' : 'hidden'
          }`}
        >
          上下拖拽拉杆{isInflate ? '打气' : '抽气'}
        </div>
      </div>

      {/* Mobile + Desktop Top-Right Floating Glass Controls */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() =>
              setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))
            }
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
            onClick={() =>
              setActivePopover((p) => (p === 'params' ? 'none' : 'params'))
            }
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
            onClick={() =>
              setActivePopover((p) => (p === 'data' ? 'none' : 'data'))
            }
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
            onClick={handleFullReset}
            title="重置实验"
            aria-label="重置实验"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="gas-pump-variable-mass"
              moduleTitle="变质量气体：打气与抽气模型"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <ParamsSheet
              config={config}
              onChange={handlePatchConfig}
              onSelectMode={handleSelectMode}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <DataSheet
              telemetry={telemetry}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Stroke Control Dock */}
      <BottomStageBar
        presets={GAS_PUMP_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
