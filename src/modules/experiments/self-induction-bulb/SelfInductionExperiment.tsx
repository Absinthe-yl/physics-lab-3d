import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, NotebookPen, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { CircuitSchematicCard } from '../../../core/ui/CircuitSchematicCard';
import { SelfInductionSchematic } from '../../../core/ui/CircuitSchematics';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { DataSheet } from './components/DataSheet';
import { ParamsSheet } from './components/ParamsSheet';
import { SIM_DURATION_S, solveSelfInduction } from './physics';
import { SelfInductionLabels, SelfInductionScene } from './SelfInductionScene';
import {
  CircuitMode,
  INITIAL_SELF_INDUCTION_CONFIG,
  SELF_INDUCTION_CAMERA_PRESETS,
  SelfInductionCameraPresetId,
  SelfInductionConfig,
  SelfInductionTelemetry,
} from './types';

const INITIAL_TELEMETRY = solveSelfInduction(INITIAL_SELF_INDUCTION_CONFIG, 0);

interface SelfInductionExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const SelfInductionExperiment: React.FC<SelfInductionExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SelfInductionScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during orbit/animation)
  const switchLabelRef = useRef<HTMLDivElement | null>(null);
  const coilLabelRef = useRef<HTMLDivElement | null>(null);
  const bulbALabelRef = useRef<HTMLDivElement | null>(null);
  const bulbBLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<SelfInductionConfig>(INITIAL_SELF_INDUCTION_CONFIG);
  const [telemetry, setTelemetry] = useState<SelfInductionTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(0.5);
  const [activePreset, setActivePreset] = useState<SelfInductionCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new SelfInductionScene(container, INITIAL_SELF_INDUCTION_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onLabels: (labels: SelfInductionLabels) => {
        applyProjectedStyle(switchLabelRef.current, labels.switchLabel);
        applyProjectedStyle(coilLabelRef.current, labels.coilLabel);
        applyProjectedStyle(bulbALabelRef.current, labels.bulbALabel);
        applyProjectedStyle(bulbBLabelRef.current, labels.bulbBLabel);
      },
      onPlaybackChange: (isPlaying) => {
        setPlaying(isPlaying);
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

  const handlePatchConfig = useCallback((patch: Partial<SelfInductionConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleApplyPreset = useCallback((patch: Partial<SelfInductionConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
    sceneRef.current?.restart();
  }, []);

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      sceneRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleSeek = useCallback((t: number) => {
    sceneRef.current?.seek(t);
  }, []);

  const handleSpeedChange = useCallback((s: number) => {
    setSpeed(s);
    sceneRef.current?.setSpeed(s);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.restart();
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as SelfInductionCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_SELF_INDUCTION_CONFIG);
    setSpeed(0.5);
    sceneRef.current?.setSpeed(0.5);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
    sceneRef.current?.resetPositions();
    sceneRef.current?.restart();
  }, []);

  const isCutoff = config.mode === 'cutoff';
  const isReversed = isCutoff && telemetry.iBulbA < -0.01;
  const isFlashing = isCutoff && isReversed && telemetry.brightnessRatio > 1.15;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Floating Liquid Glass Labels (Tailwind opacity-0 avoids inline override) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={switchLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${
            telemetry.switchClosed ? 'text-emerald-700' : 'text-rose-700'
          }`}
        >
          电键 S {telemetry.switchClosed ? '闭合' : '断开'}
        </div>

        <div
          ref={coilLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          线圈 L {telemetry.iInductorA.toFixed(2)} A
        </div>

        <div
          ref={bulbALabelRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md tabular-nums opacity-0 ${
            isFlashing
              ? 'bg-amber-500/95 text-white'
              : isReversed
                ? 'bg-rose-600/90 text-white'
                : 'liquid-glass text-amber-800'
          }`}
        >
          {isCutoff
            ? isFlashing
              ? `灯泡 闪亮 ${telemetry.iBulbA.toFixed(2)} A`
              : isReversed
                ? `灯泡 反向 ${telemetry.iBulbA.toFixed(2)} A`
                : `灯泡 ${telemetry.iBulbA.toFixed(2)} A`
            : `灯泡 A ${telemetry.iBulbA.toFixed(2)} A`}
        </div>

        <div
          ref={bulbBLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums opacity-0"
        >
          灯泡 B {telemetry.iBulbBA.toFixed(2)} A
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Circuit Mode Segmented Glass Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'cutoff' as CircuitMode, label: '断电自感' },
                { id: 'turnon' as CircuitMode, label: '通电自感' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handlePatchConfig({ mode: m.id })}
                className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                  config.mode === m.id
                    ? 'liquid-glass-active font-semibold text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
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

        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="self-induction-bulb"
              moduleTitle="自感与小灯泡闪亮"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <DataSheet
              config={config}
              telemetry={telemetry}
              onApplyPreset={handleApplyPreset}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <ParamsSheet
              config={config}
              onChange={handlePatchConfig}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Top-Left Live Circuit Schematic */}
      <CircuitSchematicCard
        subtitle={
          config.mode === 'cutoff'
            ? telemetry.phase === 'cutoff-decay'
              ? '断电瞬间：自感反向环流'
              : '断电自感并联回路'
            : '通电自感双支路对比'
        }
      >
        <SelfInductionSchematic
          mode={config.mode}
          switchClosed={telemetry.switchClosed}
          isDecaying={telemetry.phase === 'cutoff-decay'}
        />
      </CircuitSchematicCard>

      {/* Bottom Floating Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={SELF_INDUCTION_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.timeS}
            duration={SIM_DURATION_S}
            playing={playing}
            speed={speed}
            speeds={[0.1, 0.25, 0.5, 1]}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onSpeedChange={handleSpeedChange}
            onRestart={handleRestart}
          />
        }
      />
    </div>
  );
};
