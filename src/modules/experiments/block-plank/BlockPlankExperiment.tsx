import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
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
import { BlockPlankLabels, BlockPlankScene } from './BlockPlankScene';
import { AnalysisSheet } from './components/AnalysisSheet';
import { MiniAFChart } from './components/MiniAFChart';
import { ParamsPopover } from './components/ParamsPopover';
import { solveBlockPlankAtTime } from './physics';
import {
  BLOCK_PLANK_CAMERA_PRESETS,
  BlockPlankCameraPresetId,
  BlockPlankConfig,
  BlockPlankTelemetry,
  FORCE_MAX_N,
  FORCE_MIN_N,
  INITIAL_BLOCK_PLANK_CONFIG,
} from './types';

const INITIAL_TELEMETRY = solveBlockPlankAtTime(INITIAL_BLOCK_PLANK_CONFIG, 0);

interface BlockPlankExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const BlockPlankExperiment: React.FC<BlockPlankExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BlockPlankScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit)
  const blockARef = useRef<HTMLDivElement | null>(null);
  const plankBRef = useRef<HTMLDivElement | null>(null);
  const forceFRef = useRef<HTMLDivElement | null>(null);
  const fABRef = useRef<HTMLDivElement | null>(null);
  const fBARef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<BlockPlankConfig>(INITIAL_BLOCK_PLANK_CONFIG);
  const [telemetry, setTelemetry] = useState<BlockPlankTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [sweepAtCritical, setSweepAtCritical] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [activePreset, setActivePreset] = useState<BlockPlankCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new BlockPlankScene(container, INITIAL_BLOCK_PLANK_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: BlockPlankLabels) => {
        applyProjectedStyle(blockARef.current, labels.blockA);
        applyProjectedStyle(plankBRef.current, labels.plankB);
        applyProjectedStyle(forceFRef.current, labels.forceF);
        applyProjectedStyle(fABRef.current, labels.fAB);
        applyProjectedStyle(fBARef.current, labels.fBA);
      },
      onForceDrag: (forceN) => {
        setSweeping(false);
        setSweepAtCritical(false);
        setConfig((prev) => ({ ...prev, forceN }));
      },
      onForceSweepUpdate: (forceN, isAtCritical) => {
        setSweepAtCritical(isAtCritical);
        setConfig((prev) =>
          Math.abs(prev.forceN - forceN) >= 0.05 ? { ...prev, forceN } : prev
        );
      },
      onForceSweepEnd: () => {
        setSweeping(false);
        setSweepAtCritical(false);
      },
      onTogglePlay: () => {
        setSweeping(false);
        setSweepAtCritical(false);
        setPlaying((prev) => {
          const next = !prev;
          sceneRef.current?.setPlayback(next, speedRef.current);
          return next;
        });
      },
      onPlaybackEnd: () => {
        setPlaying(false);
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
    setSweeping(false);
    setSweepAtCritical(false);
    setPlaying((prev) => {
      const next = !prev;
      sceneRef.current?.setPlayback(next, speedRef.current);
      return next;
    });
  }, []);

  const handleToggleSweep = useCallback(() => {
    setSweeping((prev) => {
      if (prev) {
        sceneRef.current?.stopForceSweep(false);
        setSweepAtCritical(false);
        return false;
      }
      setPlaying(false);
      sceneRef.current?.startForceSweep();
      return true;
    });
  }, []);

  const handleForceScrub = useCallback((forceN: number) => {
    sceneRef.current?.stopForceSweep(false);
    setSweeping(false);
    setSweepAtCritical(false);
    setConfig((prev) => ({ ...prev, forceN }));
  }, []);

  const handleSeek = useCallback((t: number) => {
    setSweeping(false);
    setSweepAtCritical(false);
    sceneRef.current?.seekTime(t);
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    setPlaying((currPlaying) => {
      sceneRef.current?.setPlayback(currPlaying, nextSpeed);
      return currPlaying;
    });
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.stopForceSweep(false);
    setSweeping(false);
    setSweepAtCritical(false);
    sceneRef.current?.seekTime(0);
    setPlaying(true);
    sceneRef.current?.setPlayback(true, speedRef.current);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as BlockPlankCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    sceneRef.current?.stopForceSweep(false);
    setSweeping(false);
    setSweepAtCritical(false);
    setPlaying(false);
    setSpeed(1);
    setConfig(INITIAL_BLOCK_PLANK_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setPlayback(false, 1);
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const handleDemoPreset = useCallback(
    (patch: Partial<BlockPlankConfig>, autoPlay = false) => {
      sceneRef.current?.stopForceSweep(false);
      setSweeping(false);
      setSweepAtCritical(false);
      setConfig((prev) => ({ ...prev, ...patch }));
      sceneRef.current?.seekTime(0);
      if (autoPlay) {
        setPlaying(true);
        sceneRef.current?.setPlayback(true, speedRef.current);
      }
    },
    []
  );

  // Combined center dock: TimelineBar + live Pulling Force F slider + 1-click Sweep Demo
  const centerDock = (
    <div className="flex flex-col md:flex-row items-center justify-center gap-2">
      <TimelineBar
        time={telemetry.time}
        duration={telemetry.duration}
        playing={playing}
        speed={speed}
        speeds={[0.25, 0.5, 1]}
        onTogglePlay={handleTogglePlay}
        onSeek={handleSeek}
        onSpeedChange={handleSpeedChange}
        onRestart={handleRestart}
      />

      <div className="flex items-center gap-2">
        <div className="liquid-glass flex items-center gap-2.5 rounded-full px-3.5 py-2 text-slate-900">
          <span className="shrink-0 text-[12px] font-semibold text-slate-800">拉力 F</span>
          <input
            type="range"
            className="ios-slider w-24 sm:w-28"
            min={FORCE_MIN_N}
            max={FORCE_MAX_N}
            step={0.1}
            value={config.forceN}
            onChange={(e) => handleForceScrub(parseFloat(e.target.value))}
            aria-label="水平拉力"
          />
          <span className="w-11 shrink-0 text-right text-[12px] font-semibold text-slate-700 tabular-nums">
            {config.forceN.toFixed(1)} N
          </span>
        </div>

        <button
          type="button"
          onClick={handleToggleSweep}
          className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition-all duration-200 active:scale-95 cursor-pointer ${
            sweeping
              ? 'bg-slate-900/92 text-white shadow-md backdrop-blur-xl'
              : 'liquid-glass text-rose-700 hover:text-rose-800'
          }`}
          title="自动扫描拉力 F 演示共速到相对滑动的临界拐点"
        >
          <Activity className="h-3.5 w-3.5" />
          {sweeping ? '停止扫力' : '扫力演示'}
        </button>
      </div>
    </div>
  );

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
          ref={blockARef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          A a<sub>A</sub> {telemetry.aA.toFixed(2)} m/s²
        </div>

        <div
          ref={plankBRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          B a<sub>B</sub> {telemetry.aB.toFixed(2)} m/s²
        </div>

        <div
          ref={forceFRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F {config.forceN.toFixed(1)} N
        </div>

        <div
          ref={fABRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          f<sub>AB</sub> {telemetry.fAB.toFixed(1)} N
        </div>

        <div
          ref={fBARef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          f<sub>BA</sub> {telemetry.fAB.toFixed(1)} N
        </div>
      </div>

      {/* Always-Accessible Floating Mini a-F Chart (Desktop top-left below Home button) */}
      {!focusMode && (
        <div
          className="hidden sm:block fixed left-6 top-[72px] z-20"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <MiniAFChart
            config={config}
            telemetry={telemetry}
            isAtCritical={sweepAtCritical}
            onForceScrub={handleForceScrub}
          />
        </div>
      )}

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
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
                setConfig((prev) => ({ ...prev, showForces: !prev.showForces }))
              }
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
                moduleId="block-plank"
                moduleTitle="板块模型与 a-F 临界折线"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <AnalysisSheet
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
                onChange={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Timeline / Force Dock */}
      <BottomStageBar
        presets={BLOCK_PLANK_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerDock}
      />
    </div>
  );
};
