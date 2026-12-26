import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  MoveVertical,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import {
  computeConveyorSummary,
  getPhaseLabel,
  sampleConveyorState,
} from './physics';
import {
  InclinedConveyorLabels,
  InclinedConveyorScene,
} from './InclinedConveyorScene';
import { AnalysisSheet } from './components/AnalysisSheet';
import { ParamsPopover } from './components/ParamsPopover';
import {
  ConveyorSimulationState,
  ConveyorSummary,
  INCLINED_CONVEYOR_CAMERA_PRESETS,
  InclinedConveyorCameraPresetId,
  InclinedConveyorConfig,
  INITIAL_INCLINED_CONVEYOR_CONFIG,
} from './types';

const INITIAL_SUMMARY = computeConveyorSummary(INITIAL_INCLINED_CONVEYOR_CONFIG);
const INITIAL_STATE = sampleConveyorState(
  INITIAL_INCLINED_CONVEYOR_CONFIG,
  INITIAL_SUMMARY,
  0
);

interface InclinedConveyorExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const InclinedConveyorExperiment: React.FC<
  InclinedConveyorExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<InclinedConveyorScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during playback/orbit)
  const blockBadgeRef = useRef<HTMLDivElement | null>(null);
  const beltBadgeRef = useRef<HTMLDivElement | null>(null);
  const scratchBadgeRef = useRef<HTMLDivElement | null>(null);
  const angleBadgeRef = useRef<HTMLDivElement | null>(null);
  const mgBadgeRef = useRef<HTMLDivElement | null>(null);
  const normalBadgeRef = useRef<HTMLDivElement | null>(null);
  const frictionBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<InclinedConveyorConfig>(
    INITIAL_INCLINED_CONVEYOR_CONFIG
  );
  const [summary, setSummary] = useState<ConveyorSummary>(INITIAL_SUMMARY);
  const [simState, setSimState] =
    useState<ConveyorSimulationState>(INITIAL_STATE);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.5);
  const [activePreset, setActivePreset] =
    useState<InclinedConveyorCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'data' | 'params'
  >('none');

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      const dur = sceneRef.current?.getSummary().totalDuration;
      if (next && dur !== undefined && simState.t >= dur - 0.005) {
        sceneRef.current?.seek(0);
      }
      return next;
    });
  }, [simState.t]);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new InclinedConveyorScene(
      container,
      INITIAL_INCLINED_CONVEYOR_CONFIG,
      {
        onStateChange: (nextState, nextSummary) => {
          setSimState(nextState);
          setSummary(nextSummary);
          const dur = sceneRef.current?.getSummary().totalDuration;
          if (dur !== undefined && nextState.t >= dur - 1e-4) {
            setPlaying(false);
          }
        },
        onLabels: (labels: InclinedConveyorLabels) => {
          applyProjectedStyle(blockBadgeRef.current, labels.blockBadge);
          applyProjectedStyle(beltBadgeRef.current, labels.beltBadge);
          applyProjectedStyle(scratchBadgeRef.current, labels.scratchBadge);
          applyProjectedStyle(angleBadgeRef.current, labels.angleBadge);
          applyProjectedStyle(mgBadgeRef.current, labels.mgBadge);
          applyProjectedStyle(normalBadgeRef.current, labels.normalBadge);
          applyProjectedStyle(frictionBadgeRef.current, labels.frictionBadge);
        },
        onTogglePlay: () => {
          setPlaying((prev) => {
            const next = !prev;
            sceneRef.current?.setPlaying(next);
            return next;
          });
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

  useEffect(() => {
    sceneRef.current?.setPlaying(playing);
  }, [playing]);

  useEffect(() => {
    sceneRef.current?.setSpeed(speed);
  }, [speed]);

  const handleConfigChange = useCallback(
    (patch: Partial<InclinedConveyorConfig>) => {
      const onlyVisualToggle =
        Object.keys(patch).length === 1 && patch.showForces !== undefined;
      if (!onlyVisualToggle) {
        setPlaying(false);
        sceneRef.current?.setPlaying(false);
        sceneRef.current?.seek(0);
      }
      setConfig((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleSeek = useCallback((t: number) => {
    setPlaying(false);
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.seek(t);
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.seek(0);
    setPlaying(true);
    sceneRef.current?.setPlaying(true);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as InclinedConveyorCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    sceneRef.current?.setPlaying(false);
    setConfig(INITIAL_INCLINED_CONVEYOR_CONFIG);
    sceneRef.current?.seek(0);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const timelineSlot = (
    <TimelineBar
      time={simState.t}
      duration={summary.totalDuration}
      playing={playing}
      speed={speed}
      speeds={[0.25, 0.5, 1]}
      onTogglePlay={handleTogglePlay}
      onSeek={handleSeek}
      onSpeedChange={setSpeed}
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
          ref={blockBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          {getPhaseLabel(simState.phase)} v{' '}
          {simState.velocity >= 0
            ? `+${simState.velocity.toFixed(2)}`
            : simState.velocity.toFixed(2)}{' '}
          m/s
        </div>

        <div
          ref={beltBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          v带 {config.beltSpeed.toFixed(1)} m/s ↑
        </div>

        <div
          ref={scratchBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          划痕 {simState.scratchLenM.toFixed(2)} m
        </div>

        <div
          ref={angleBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          θ {config.angleDeg.toFixed(0)}°
        </div>

        <div
          ref={mgBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-800/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg {simState.weightN.toFixed(1)} N
        </div>

        <div
          ref={normalBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          N {simState.normalForceN.toFixed(1)} N
        </div>

        <div
          ref={frictionBadgeRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0 ${
            simState.isSlipping ? 'bg-amber-600/92' : 'bg-emerald-600/92'
          }`}
        >
          {simState.isSlipping ? 'f动' : 'f静'} {simState.frictionN.toFixed(1)} N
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
                handleConfigChange({ showForces: !config.showForces })
              }
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showForces
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <MoveVertical className="hidden sm:block h-3.5 w-3.5" />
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
                moduleId="inclined-conveyor"
                moduleTitle="倾斜传送带与划痕生热"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <AnalysisSheet
                config={config}
                summary={summary}
                simState={simState}
                onDemoPreset={(patch) => {
                  handleConfigChange(patch);
                  setPlaying(true);
                  sceneRef.current?.setPlaying(true);
                }}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={handleConfigChange}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Timeline Playback Bar */}
      <BottomStageBar
        presets={INCLINED_CONVEYOR_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineSlot}
      />
    </div>
  );
};
