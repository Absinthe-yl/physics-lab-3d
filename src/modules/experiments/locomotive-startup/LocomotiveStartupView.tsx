import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  MoveHorizontal,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { sampleLocomotiveAt, solveLocomotiveStartup } from './physics';
import { LocomotiveLabels, LocomotiveScene } from './LocomotiveScene';
import { DataSheet } from './components/DataSheet';
import { ParamsPopover } from './components/ParamsPopover';
import {
  INITIAL_LOCOMOTIVE_CONFIG,
  LOCOMOTIVE_CAMERA_PRESETS,
  LocomotiveCameraPresetId,
  LocomotiveConfig,
  LocomotiveSolution,
  LocomotiveTelemetry,
  StartupMode,
} from './types';

const INITIAL_SOLUTION = solveLocomotiveStartup(INITIAL_LOCOMOTIVE_CONFIG);
const INITIAL_TELEMETRY = sampleLocomotiveAt(
  INITIAL_LOCOMOTIVE_CONFIG,
  INITIAL_SOLUTION,
  0,
  true
);

interface LocomotiveStartupViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const LocomotiveStartupView: React.FC<LocomotiveStartupViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LocomotiveScene | null>(null);

  // 60fps imperative 3D-tracked DOM pill refs
  const tractionPillRef = useRef<HTMLDivElement | null>(null);
  const resistancePillRef = useRef<HTMLDivElement | null>(null);
  const speedPillRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<LocomotiveConfig>(INITIAL_LOCOMOTIVE_CONFIG);
  const [solution, setSolution] = useState<LocomotiveSolution>(INITIAL_SOLUTION);
  const [telemetry, setTelemetry] = useState<LocomotiveTelemetry>(INITIAL_TELEMETRY);
  const [speed, setSpeed] = useState<number>(2);
  const [activePreset, setActivePreset] = useState<LocomotiveCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new LocomotiveScene(container, INITIAL_LOCOMOTIVE_CONFIG, {
      onTelemetry: (nextTel) => {
        setTelemetry(nextTel);
      },
      onSolutionChange: (nextSol) => {
        setSolution(nextSol);
      },
      onLabels: (labels: LocomotiveLabels) => {
        applyProjectedStyle(tractionPillRef.current, labels.tractionLabel);
        applyProjectedStyle(resistancePillRef.current, labels.resistanceLabel);
        applyProjectedStyle(speedPillRef.current, labels.speedLabel);
      },
    });

    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  const updateConfig = useCallback(
    (patch: Partial<LocomotiveConfig>, resetTime = false) => {
      setConfig((prev) => {
        const next = { ...prev, ...patch };
        sceneRef.current?.updateConfig(next, resetTime);
        return next;
      });
    },
    []
  );

  const handleModeSwitch = useCallback(
    (mode: StartupMode) => {
      if (mode === config.mode) return;
      updateConfig({ mode }, true);
    },
    [config.mode, updateConfig]
  );

  const handleTogglePlay = useCallback(() => {
    sceneRef.current?.togglePlay();
  }, []);

  const handleSeek = useCallback((t: number) => {
    sceneRef.current?.seek(t);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.restart();
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    sceneRef.current?.setPlaybackSpeed(nextSpeed);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as LocomotiveCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_LOCOMOTIVE_CONFIG);
    setSpeed(2);
    setActivePreset('front');
    sceneRef.current?.setPlaybackSpeed(2);
    sceneRef.current?.updateConfig(INITIAL_LOCOMOTIVE_CONFIG, true);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const timelineDock = (
    <TimelineBar
      time={telemetry.t}
      duration={telemetry.duration}
      playing={telemetry.playing}
      speed={speed}
      speeds={[0.5, 1, 2, 4]}
      onTogglePlay={handleTogglePlay}
      onSeek={handleSeek}
      onSpeedChange={handleSpeedChange}
      onRestart={handleRestart}
    />
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (Tailwind opacity-0, imperative 60fps updates) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={tractionPillRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F<sub>牵</sub> {(telemetry.F / 1000).toFixed(2)} kN
        </div>

        <div
          ref={resistancePillRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-700/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          f<sub>阻</sub> {(telemetry.f / 1000).toFixed(2)} kN
        </div>

        <div
          ref={speedPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-3 py-1 text-[11.5px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          v {telemetry.v.toFixed(1)} m/s   P {telemetry.pKw.toFixed(1)} kW   a{' '}
          {telemetry.a.toFixed(2)} m/s²
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Startup Mode Segmented Glass Pill */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {(
                [
                  { id: 'const-accel' as StartupMode, label: '恒定加速度启动' },
                  { id: 'const-power' as StartupMode, label: '恒定功率启动' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleModeSwitch(item.id)}
                  className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                    config.mode === item.id
                      ? 'liquid-glass-active font-semibold text-slate-900'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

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
              onClick={() => updateConfig({ showForces: !config.showForces })}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showForces
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <MoveHorizontal className="hidden sm:block h-3.5 w-3.5" />
              受力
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
                moduleId="locomotive-startup"
                moduleTitle="机车启动（恒定功率与恒定加速度）"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <DataSheet
                config={config}
                solution={solution}
                telemetry={telemetry}
                onSeek={handleSeek}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                solution={solution}
                onChange={(patch) => updateConfig(patch, true)}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={LOCOMOTIVE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineDock}
      />
    </div>
  );
};
