import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  MoveUpRight,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { BinaryStarLabels, BinaryStarScene } from './BinaryStarScene';
import { DataSheet } from './components/DataSheet';
import { ParamsPopover } from './components/ParamsPopover';
import { clampMass, clampSeparation, massesFromRatio, solveBinaryStar } from './physics';
import {
  BINARY_STAR_CAMERA_PRESETS,
  BinaryStarCameraPresetId,
  BinaryStarConfig,
  BinaryStarTelemetry,
  INITIAL_BINARY_STAR_CONFIG,
  MAX_MASS_RATIO,
  MAX_SEPARATION_L,
  MIN_MASS_RATIO,
  MIN_SEPARATION_L,
} from './types';

const INITIAL_TELEMETRY = solveBinaryStar(INITIAL_BINARY_STAR_CONFIG);

interface BinaryStarExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const BinaryStarExperiment: React.FC<BinaryStarExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BinaryStarScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during orbit/drag)
  const starARef = useRef<HTMLDivElement | null>(null);
  const starBRef = useRef<HTMLDivElement | null>(null);
  const comORef = useRef<HTMLDivElement | null>(null);
  const forceARef = useRef<HTMLDivElement | null>(null);
  const forceBRef = useRef<HTMLDivElement | null>(null);
  const velARef = useRef<HTMLDivElement | null>(null);
  const velBRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<BinaryStarConfig>(INITIAL_BINARY_STAR_CONFIG);
  const [telemetry, setTelemetry] = useState<BinaryStarTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<BinaryStarCameraPresetId>('oblique');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const applyPatch = useCallback((patch: Partial<BinaryStarConfig>) => {
    setConfig((prev) => ({
      ...prev,
      ...patch,
      m1: patch.m1 !== undefined ? clampMass(patch.m1) : prev.m1,
      m2: patch.m2 !== undefined ? clampMass(patch.m2) : prev.m2,
      separationL:
        patch.separationL !== undefined
          ? clampSeparation(patch.separationL)
          : prev.separationL,
    }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const createdScene = new BinaryStarScene(container, INITIAL_BINARY_STAR_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: BinaryStarLabels) => {
        applyProjectedStyle(starARef.current, labels.starA);
        applyProjectedStyle(starBRef.current, labels.starB);
        applyProjectedStyle(comORef.current, labels.comO);
        applyProjectedStyle(forceARef.current, labels.forceA);
        applyProjectedStyle(forceBRef.current, labels.forceB);
        applyProjectedStyle(velARef.current, labels.velA);
        applyProjectedStyle(velBRef.current, labels.velB);
      },
      onConfigDrag: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
      onTogglePlay: () => {
        setConfig((prev) => ({ ...prev, playing: !prev.playing }));
      },
    });

    sceneRef.current = createdScene;
    return () => {
      sceneRef.current?.dispose();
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

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as BinaryStarCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_BINARY_STAR_CONFIG);
    setActivePreset('oblique');
    sceneRef.current?.resetPhase();
    sceneRef.current?.setCameraPreset('oblique');
  }, []);

  const clampedRatio = Math.max(
    MIN_MASS_RATIO,
    Math.min(MAX_MASS_RATIO, config.m1 / Math.max(0.1, config.m2))
  );

  // Sleek 1-row iOS 26 Liquid Glass Quick Control Dock
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-3.5 md:px-4 py-2.5 md:py-1.5 text-slate-900">
      {/* Play / Pause button */}
      <button
        type="button"
        onClick={() => applyPatch({ playing: !config.playing })}
        title={config.playing ? '暂停运行' : '继续运行'}
        aria-label={config.playing ? '暂停运行' : '继续运行'}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white shadow-xs transition hover:bg-slate-800 active:scale-95 cursor-pointer self-center"
      >
        {config.playing ? (
          <Pause className="h-3.5 w-3.5 fill-current" />
        ) : (
          <Play className="h-3.5 w-3.5 fill-current translate-x-[0.5px]" />
        )}
      </button>

      <div className="hidden md:block h-5 w-px shrink-0 bg-slate-900/10" />

      {/* Slider 1: Mass ratio m1 / m2 */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-rose-700">
          质量比 m₁ / m₂
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={MIN_MASS_RATIO}
          max={MAX_MASS_RATIO}
          step={0.05}
          value={clampedRatio}
          onChange={(e) => {
            const nextRatio = parseFloat(e.target.value);
            const { m1, m2 } = massesFromRatio(nextRatio, config.m1 + config.m2);
            setConfig((prev) => ({ ...prev, m1, m2 }));
          }}
          aria-label="质量比"
        />
        <span className="w-10 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {clampedRatio.toFixed(2)}
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      {/* Slider 2: Separation L */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-slate-700">双星间距 L</span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={MIN_SEPARATION_L}
          max={MAX_SEPARATION_L}
          step={0.1}
          value={config.separationL}
          onChange={(e) => applyPatch({ separationL: parseFloat(e.target.value) })}
          aria-label="双星间距"
        />
        <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.separationL.toFixed(1)} AU
        </span>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (Tailwind opacity-0 avoids inline style conflicts) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={starARef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          A  m₁ {config.m1.toFixed(1)}  r₁ {telemetry.r1.toFixed(2)}
        </div>

        <div
          ref={starBRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          B  m₂ {config.m2.toFixed(1)}  r₂ {telemetry.r2.toFixed(2)}
        </div>

        <div
          ref={comORef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 opacity-0"
        >
          O 质心
        </div>

        <div
          ref={forceARef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F {telemetry.forceF.toFixed(1)}
        </div>

        <div
          ref={forceBRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F {telemetry.forceF.toFixed(1)}
        </div>

        <div
          ref={velARef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v₁ {telemetry.v1.toFixed(2)}
        </div>

        <div
          ref={velBRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v₂ {telemetry.v2.toFixed(2)}
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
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
              onClick={() => applyPatch({ showVectors: !config.showVectors })}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showVectors
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <MoveUpRight className="hidden sm:block h-3.5 w-3.5" />
              受力/速度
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
              onClick={handleReset}
              title="重置"
              aria-label="重置"
              className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          {activePopover === 'notes' && (
            <div className="flex w-full justify-center sm:justify-end">
              <NotesSheet
                moduleId="binary-star"
                moduleTitle="双星模型"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <DataSheet
                config={config}
                telemetry={telemetry}
                onDemoPreset={(patch) => applyPatch(patch)}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={(patch) => applyPatch(patch)}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Core Parameter Dock */}
      <BottomStageBar
        presets={BINARY_STAR_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
