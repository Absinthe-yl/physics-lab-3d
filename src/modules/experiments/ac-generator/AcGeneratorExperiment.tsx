import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Compass,
  Layers,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { AcGeneratorLabels, AcGeneratorScene } from './AcGeneratorScene';
import { AnalysisSheet } from './components/AnalysisSheet';
import { ParamsPopover } from './components/ParamsPopover';
import { evaluateAcGenerator } from './physics';
import {
  AC_GENERATOR_CAMERA_PRESETS,
  AcGeneratorCameraPresetId,
  AcGeneratorConfig,
  AcGeneratorTelemetry,
  INITIAL_AC_GENERATOR_CONFIG,
} from './types';

const INITIAL_TELEMETRY = evaluateAcGenerator(INITIAL_AC_GENERATOR_CONFIG, 0);

interface AcGeneratorExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const AcGeneratorExperiment: React.FC<AcGeneratorExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<AcGeneratorScene | null>(null);

  // 60fps imperative DOM pill refs (Tailwind opacity-0 avoids style conflict)
  const neutralPillRef = useRef<HTMLDivElement | null>(null);
  const fieldBPillRef = useRef<HTMLDivElement | null>(null);
  const armABPillRef = useRef<HTMLDivElement | null>(null);
  const armCDPillRef = useRef<HTMLDivElement | null>(null);
  const slipRingsPillRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<AcGeneratorConfig>(INITIAL_AC_GENERATOR_CONFIG);
  const [telemetry, setTelemetry] = useState<AcGeneratorTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(0.5);
  const [activePreset, setActivePreset] = useState<AcGeneratorCameraPresetId>('angle');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new AcGeneratorScene(container, INITIAL_AC_GENERATOR_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: AcGeneratorLabels) => {
        applyProjectedStyle(neutralPillRef.current, labels.neutralPlane);
        applyProjectedStyle(fieldBPillRef.current, labels.fieldB);
        applyProjectedStyle(armABPillRef.current, labels.armAB);
        applyProjectedStyle(armCDPillRef.current, labels.armCD);
        applyProjectedStyle(slipRingsPillRef.current, labels.slipRings);
      },
      onPlayingChange: (nextPlaying) => {
        setPlaying(nextPlaying);
        sceneRef.current?.setPlaying(nextPlaying);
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

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      sceneRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleSeek = useCallback((t: number) => {
    sceneRef.current?.seekTime(t);
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    sceneRef.current?.setSpeed(nextSpeed);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.restart();
  }, []);

  const handleJumpAngle = useCallback((deg: number) => {
    setPlaying(false);
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.setAngleDeg(deg);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as AcGeneratorCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_AC_GENERATOR_CONFIG);
    setSpeed(0.5);
    setPlaying(true);
    setActivePreset('angle');
    sceneRef.current?.setSpeed(0.5);
    sceneRef.current?.setPlaying(true);
    sceneRef.current?.restart();
    sceneRef.current?.setCameraPreset('angle');
  }, []);

  const abDirText =
    telemetry.currentDir === 1
      ? 'ab (a→b)'
      : telemetry.currentDir === -1
        ? 'ab (b→a)'
        : 'ab (换向)';
  const cdDirText =
    telemetry.currentDir === 1
      ? 'cd (c→d)'
      : telemetry.currentDir === -1
        ? 'cd (d→c)'
        : 'cd (换向)';

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (zero React opacity conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={neutralPillRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors opacity-0 ${
            telemetry.atNeutralPlane ? 'text-emerald-700' : 'text-sky-700'
          }`}
        >
          中性面
        </div>

        <div
          ref={fieldBPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          B {config.fieldB.toFixed(2)} T
        </div>

        <div
          ref={armABPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 opacity-0"
        >
          {abDirText}
        </div>

        <div
          ref={armCDPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 opacity-0"
        >
          {cdDirText}
        </div>

        <div
          ref={slipRingsPillRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-medium text-slate-600 opacity-0"
        >
          滑环 电刷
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
              onClick={() =>
                setConfig((prev) => ({ ...prev, showVectors: !prev.showVectors }))
              }
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showVectors
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <Compass className="hidden sm:block h-3.5 w-3.5" />
              矢量
            </button>

            <button
              type="button"
              onClick={() =>
                setConfig((prev) => ({
                  ...prev,
                  showNeutralPlane: !prev.showNeutralPlane,
                }))
              }
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showNeutralPlane
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <Layers className="hidden sm:block h-3.5 w-3.5" />
              中性面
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
              <Activity className="hidden sm:block h-3.5 w-3.5" />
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
                moduleId="ac-generator"
                moduleTitle="交变电流与中性面"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <AnalysisSheet
                config={config}
                telemetry={telemetry}
                onJumpAngle={handleJumpAngle}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={(patch) =>
                  setConfig((prev) => ({ ...prev, ...patch }))
                }
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Timeline Playback Scrubber */}
      <BottomStageBar
        presets={AC_GENERATOR_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.time}
            duration={telemetry.period}
            playing={playing}
            speed={speed}
            speeds={[0.25, 0.5, 1]}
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
