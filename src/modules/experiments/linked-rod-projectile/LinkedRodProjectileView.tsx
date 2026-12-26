import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  MoveUpRight,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { solveInitialTelemetry } from './physics';
import {
  LinkedRodProjectileLabels,
  LinkedRodProjectileScene,
} from './LinkedRodProjectileScene';
import { AnalysisSheet } from './components/AnalysisSheet';
import { ParamsPopover } from './components/ParamsPopover';
import {
  ExperimentMode,
  INITIAL_LINKED_ROD_CONFIG,
  LINKED_ROD_CAMERA_PRESETS,
  LinkedRodCameraPresetId,
  LinkedRodProjectileConfig,
  LinkedRodProjectileTelemetry,
} from './types';

const INIT_SOLVE = solveInitialTelemetry(INITIAL_LINKED_ROD_CONFIG);
const INITIAL_TELEMETRY: LinkedRodProjectileTelemetry = {
  mode: INITIAL_LINKED_ROD_CONFIG.mode,
  rod: INIT_SOLVE.rod,
  incline: INIT_SOLVE.incline,
  timeS: INIT_SOLVE.rod.timeS,
  durationS: INIT_SOLVE.rod.durationS,
  playing: false,
};

interface LinkedRodProjectileViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const LinkedRodProjectileView: React.FC<LinkedRodProjectileViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LinkedRodProjectileScene | null>(null);

  // 60fps imperative DOM pill refs (Tailwind opacity-0, zero React style opacity conflict)
  const rodARef = useRef<HTMLDivElement | null>(null);
  const rodBRef = useRef<HTMLDivElement | null>(null);
  const rodVCommonRef = useRef<HTMLDivElement | null>(null);
  const rodThetaRef = useRef<HTMLDivElement | null>(null);
  const incLaunchRef = useRef<HTMLDivElement | null>(null);
  const incBallRef = useRef<HTMLDivElement | null>(null);
  const incThetaRef = useRef<HTMLDivElement | null>(null);
  const incAlphaRef = useRef<HTMLDivElement | null>(null);
  const incRangeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<LinkedRodProjectileConfig>(INITIAL_LINKED_ROD_CONFIG);
  const [telemetry, setTelemetry] = useState<LinkedRodProjectileTelemetry>(INITIAL_TELEMETRY);
  const [speed, setSpeed] = useState<number>(0.5);
  const [activePreset, setActivePreset] = useState<LinkedRodCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const patchConfig = useCallback((patch: Partial<LinkedRodProjectileConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new LinkedRodProjectileScene(container, INITIAL_LINKED_ROD_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onLabels: (labels: LinkedRodProjectileLabels) => {
        applyProjectedStyle(rodARef.current, labels.rodA);
        applyProjectedStyle(rodBRef.current, labels.rodB);
        applyProjectedStyle(rodVCommonRef.current, labels.rodVCommon);
        applyProjectedStyle(rodThetaRef.current, labels.rodTheta);
        applyProjectedStyle(incLaunchRef.current, labels.incLaunch);
        applyProjectedStyle(incBallRef.current, labels.incBall);
        applyProjectedStyle(incThetaRef.current, labels.incTheta);
        applyProjectedStyle(incAlphaRef.current, labels.incAlpha);
        applyProjectedStyle(incRangeRef.current, labels.incRange);
      },
      onConfigDrag: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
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

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as LinkedRodCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    sceneRef.current?.setPlaybackSpeed(nextSpeed);
  }, []);

  const handleReset = useCallback(() => {
    setConfig((prev) => ({
      ...INITIAL_LINKED_ROD_CONFIG,
      mode: prev.mode,
    }));
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const centerTimeline = (
    <TimelineBar
      time={telemetry.timeS}
      duration={telemetry.durationS}
      playing={telemetry.playing}
      speed={speed}
      speeds={[0.25, 0.5, 1]}
      onTogglePlay={() => sceneRef.current?.togglePlay()}
      onSeek={(t) => sceneRef.current?.seekTime(t)}
      onSpeedChange={handleSpeedChange}
      onRestart={() => sceneRef.current?.restartPlayback()}
    />
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        {/* Mode 1: Linked Rod Labels */}
        <div
          ref={rodARef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          A v₁ {telemetry.rod.v1.toFixed(2)} m/s
        </div>

        <div
          ref={rodBRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          B v₂ {telemetry.rod.v2.toFixed(2)} m/s
        </div>

        <div
          ref={rodVCommonRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v杆 {telemetry.rod.vRodA.toFixed(2)} m/s
        </div>

        <div
          ref={rodThetaRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800 tabular-nums opacity-0"
        >
          θ {telemetry.rod.thetaDeg.toFixed(1)}°
        </div>

        {/* Mode 2: Incline Projectile Labels */}
        <div
          ref={incLaunchRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v₀ {telemetry.incline.v0.toFixed(1)} m/s
        </div>

        <div
          ref={incBallRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v {telemetry.incline.speed.toFixed(2)} m/s
        </div>

        <div
          ref={incThetaRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          θ {telemetry.incline.thetaDeg.toFixed(1)}°
        </div>

        <div
          ref={incAlphaRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          α {telemetry.incline.alphaLandDeg.toFixed(1)}°
        </div>

        <div
          ref={incRangeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-medium text-slate-700 tabular-nums opacity-0"
        >
          x {telemetry.incline.xLandM.toFixed(2)} m  y {telemetry.incline.yLandM.toFixed(2)} m
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Mode Segmented Glass Pill */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {([
                { id: 'rod' as ExperimentMode, label: '墙角轻杆关联速度' },
                { id: 'incline' as ExperimentMode, label: '斜面平抛' },
              ]).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => patchConfig({ mode: m.id })}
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
              onClick={() => patchConfig({ showVectors: !config.showVectors })}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showVectors
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <MoveUpRight className="hidden sm:block h-3.5 w-3.5" />
              矢量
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
                moduleId="linked-rod-projectile"
                moduleTitle="墙角轻杆与斜面平抛"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <AnalysisSheet
                config={config}
                telemetry={telemetry}
                onDemoPreset={patchConfig}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={patchConfig}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Precision Playback Bar */}
      <BottomStageBar
        presets={LINKED_ROD_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerTimeline}
      />
    </div>
  );
};
