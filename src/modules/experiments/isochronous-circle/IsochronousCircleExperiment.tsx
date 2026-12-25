import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { DataSheet } from './components/DataSheet';
import { ParamsPopover } from './components/ParamsPopover';
import {
  IsochronousCircleScene,
  IsochronousLabels,
} from './IsochronousCircleScene';
import { clampMiddleAngle, solveIsochronousSystem } from './physics';
import {
  ExperimentMode,
  INITIAL_ISOCHRONOUS_CONFIG,
  ISOCHRONOUS_CAMERA_PRESETS,
  IsochronousCameraPresetId,
  IsochronousConfig,
  IsochronousTelemetry,
} from './types';

const INITIAL_TELEMETRY = solveIsochronousSystem(
  INITIAL_ISOCHRONOUS_CONFIG,
  0,
  false,
  1
);

interface IsochronousCircleExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const IsochronousCircleExperiment: React.FC<
  IsochronousCircleExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<IsochronousCircleScene | null>(null);

  // 60fps imperative 3D-tracked DOM pill refs (Tailwind opacity-0, zero React style opacity conflict)
  const topOrBaseRef = useRef<HTMLDivElement | null>(null);
  const track0Ref = useRef<HTMLDivElement | null>(null);
  const track1Ref = useRef<HTMLDivElement | null>(null);
  const track2Ref = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<IsochronousConfig>(INITIAL_ISOCHRONOUS_CONFIG);
  const [telemetry, setTelemetry] = useState<IsochronousTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<IsochronousCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>(
    'none'
  );

  const applyConfigPatch = useCallback((patch: Partial<IsochronousConfig>) => {
    setConfig((prev) => {
      const nextMode = patch.mode ?? prev.mode;
      const nextAngle = clampMiddleAngle(
        patch.middleAngleDeg ?? prev.middleAngleDeg,
        nextMode
      );
      return {
        ...prev,
        ...patch,
        mode: nextMode,
        middleAngleDeg: nextAngle,
      };
    });
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new IsochronousCircleScene(container, INITIAL_ISOCHRONOUS_CONFIG, {
      onTelemetry: (nextTelemetry) => {
        setTelemetry(nextTelemetry);
      },
      onLabels: (labels: IsochronousLabels) => {
        applyProjectedStyle(topOrBaseRef.current, labels.topOrBase);
        applyProjectedStyle(track0Ref.current, labels.tracks[0]);
        applyProjectedStyle(track1Ref.current, labels.tracks[1]);
        applyProjectedStyle(track2Ref.current, labels.tracks[2]);
      },
      onMiddleAngleDrag: (angleDeg) => {
        setConfig((prev) => ({ ...prev, middleAngleDeg: angleDeg }));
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
    const id = presetId as IsochronousCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_ISOCHRONOUS_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
    sceneRef.current?.seek(0);
  }, []);

  const isCircle = config.mode === 'circle';

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (Tailwind opacity-0, zero inline opacity conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={topOrBaseRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          {isCircle
            ? `释放点 A  R ${config.radiusM.toFixed(2)} m`
            : `公共底边 d ${config.baseM.toFixed(2)} m`}
        </div>

        <div
          ref={track0Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          30°  {telemetry.tracks[0].arrivalTimeS.toFixed(2)} s
        </div>

        <div
          ref={track1Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          θ₂ {telemetry.tracks[1].angleDeg.toFixed(1)}°  {telemetry.tracks[1].arrivalTimeS.toFixed(2)} s
        </div>

        <div
          ref={track2Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums opacity-0"
        >
          60°  {telemetry.tracks[2].arrivalTimeS.toFixed(2)} s
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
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
                  { id: 'circle' as ExperimentMode, label: '等时圆' },
                  { id: 'same-base' as ExperimentMode, label: '同底斜面' },
                ]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => applyConfigPatch({ mode: m.id })}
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
                moduleId="isochronous-circle"
                moduleTitle="等时圆与同底斜面"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <DataSheet
                config={config}
                telemetry={telemetry}
                onDemoPreset={applyConfigPatch}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={applyConfigPatch}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Precision Timeline Scrubber */}
      <BottomStageBar
        presets={ISOCHRONOUS_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.timeS}
            duration={telemetry.durationS}
            playing={telemetry.playing}
            speed={telemetry.speed}
            speeds={[0.25, 0.5, 1]}
            onTogglePlay={() => sceneRef.current?.togglePlay()}
            onRestart={() => sceneRef.current?.restart()}
            onSeek={(t) => sceneRef.current?.seek(t)}
            onSpeedChange={(s) => sceneRef.current?.setSpeed(s)}
          />
        }
      />
    </div>
  );
};
