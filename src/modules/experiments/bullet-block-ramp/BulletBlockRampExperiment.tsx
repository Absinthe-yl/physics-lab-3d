import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import {
  BulletBlockRampScene,
  BulletRampLabels,
} from './BulletBlockRampScene';
import { DataSheet } from './components/DataSheet';
import { ParamsPopover } from './components/ParamsPopover';
import { buildSimulation, sampleSimulation } from './physics';
import {
  BULLET_RAMP_CAMERA_PRESETS,
  BulletBlockRampConfig,
  BulletBlockRampTelemetry,
  BulletRampCameraPresetId,
  ExperimentMode,
  INITIAL_BULLET_RAMP_CONFIG,
} from './types';

const INITIAL_TELEMETRY = sampleSimulation(
  buildSimulation(INITIAL_BULLET_RAMP_CONFIG),
  0
);

interface BulletBlockRampExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const BulletBlockRampExperiment: React.FC<
  BulletBlockRampExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BulletBlockRampScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during animation/orbit)
  const body1Ref = useRef<HTMLDivElement | null>(null);
  const body2Ref = useRef<HTMLDivElement | null>(null);
  const metricRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<BulletBlockRampConfig>(
    INITIAL_BULLET_RAMP_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<BulletBlockRampTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.25);
  const [activePreset, setActivePreset] =
    useState<BulletRampCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'data' | 'params'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new BulletBlockRampScene(
      container,
      INITIAL_BULLET_RAMP_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: BulletRampLabels) => {
          applyProjectedStyle(body1Ref.current, labels.body1);
          applyProjectedStyle(body2Ref.current, labels.body2);
          applyProjectedStyle(metricRef.current, labels.metric);
        },
        onPlayingChange: setPlaying,
        onObjectClick: () => {
          sceneRef.current?.togglePlay();
        },
      }
    );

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

  const handleModeChange = useCallback((mode: ExperimentMode) => {
    const nextSpeed = mode === 'bullet' ? 0.25 : 0.5;
    setSpeed(nextSpeed);
    sceneRef.current?.setPlaybackSpeed(nextSpeed);
    setConfig((prev) => (prev.mode === mode ? prev : { ...prev, mode }));
  }, []);

  const handleConfigPatch = useCallback(
    (patch: Partial<BulletBlockRampConfig>) => {
      setConfig((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleDemoPreset = useCallback(
    (patch: Partial<BulletBlockRampConfig>) => {
      setConfig((prev) => ({ ...prev, ...patch }));
      requestAnimationFrame(() => {
        sceneRef.current?.restart(true);
      });
    },
    []
  );

  const handleTogglePlay = useCallback(() => {
    sceneRef.current?.togglePlay();
  }, []);

  const handleSeek = useCallback((t: number) => {
    sceneRef.current?.seek(t);
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    sceneRef.current?.setPlaybackSpeed(nextSpeed);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.restart(true);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as BulletRampCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_BULLET_RAMP_CONFIG);
    setSpeed(0.25);
    sceneRef.current?.setPlaybackSpeed(0.25);
    sceneRef.current?.restart(false);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const isBullet = config.mode === 'bullet';

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (Tailwind opacity-0 avoids inline conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={body1Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {isBullet
            ? `v₁ ${telemetry.v1x.toFixed(1)} m/s`
            : `v₁x ${telemetry.v1x.toFixed(2)} m/s`}
        </div>

        <div
          ref={body2Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v₂ {telemetry.v2.toFixed(2)} m/s
        </div>

        <div
          ref={metricRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${
            isBullet ? 'text-amber-700' : 'text-emerald-700'
          }`}
        >
          {isBullet
            ? `x相对 ${telemetry.xRel.toFixed(2)} m`
            : `h ${telemetry.heightM.toFixed(2)} m`}
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Mode Segmented Glass Pill */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {(
                [
                  { id: 'bullet' as ExperimentMode, label: '子弹打木块' },
                  { id: 'ramp' as ExperimentMode, label: '滑块冲曲面' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleModeChange(item.id)}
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
              onClick={() =>
                handleConfigPatch({ showVectors: !config.showVectors })
              }
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showVectors
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <ArrowRight className="hidden sm:block h-3.5 w-3.5" />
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
                moduleId="bullet-block-ramp"
                moduleTitle="子弹打木块与滑块冲曲面"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <DataSheet
                config={config}
                telemetry={telemetry}
                onDemoPreset={handleDemoPreset}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={handleConfigPatch}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={BULLET_RAMP_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.time}
            duration={telemetry.duration}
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
