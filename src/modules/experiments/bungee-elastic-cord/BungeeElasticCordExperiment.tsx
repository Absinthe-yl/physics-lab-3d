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
import { BungeeLabels, BungeeScene } from './BungeeScene';
import { FourGraphSheet } from './components/FourGraphSheet';
import { MiniFourGraphCard } from './components/MiniFourGraphCard';
import { ParamsPopover } from './components/ParamsPopover';
import { solveBungeeAtTime } from './physics';
import {
  BUNGEE_CAMERA_PRESETS,
  BungeeCameraPresetId,
  BungeeConfig,
  BungeeGraphTab,
  BungeeTelemetry,
  INITIAL_BUNGEE_CONFIG,
} from './types';

const INITIAL_TELEMETRY = solveBungeeAtTime(INITIAL_BUNGEE_CONFIG, 0);

interface BungeeElasticCordExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const BungeeElasticCordExperiment: React.FC<BungeeElasticCordExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BungeeScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders)
  const originRef = useRef<HTMLDivElement | null>(null);
  const tautRef = useRef<HTMLDivElement | null>(null);
  const eqRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const mgRef = useRef<HTMLDivElement | null>(null);
  const fElasticRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<BungeeConfig>(INITIAL_BUNGEE_CONFIG);
  const [telemetry, setTelemetry] = useState<BungeeTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(0.5);
  const [activeGraphTab, setActiveGraphTab] = useState<BungeeGraphTab>('a');
  const [activePreset, setActivePreset] = useState<BungeeCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new BungeeScene(container, INITIAL_BUNGEE_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: BungeeLabels) => {
        applyProjectedStyle(originRef.current, labels.origin);
        applyProjectedStyle(tautRef.current, labels.taut);
        applyProjectedStyle(eqRef.current, labels.eq);
        applyProjectedStyle(bottomRef.current, labels.bottom);
        applyProjectedStyle(mgRef.current, labels.mg);
        applyProjectedStyle(fElasticRef.current, labels.fElastic);
      },
      onDragStart: () => {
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

  const updateConfig = useCallback((patch: Partial<BungeeConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      sceneRef.current?.setPlayback(next, speedRef.current);
      return next;
    });
  }, []);

  const handleSeek = useCallback((t: number) => {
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
    sceneRef.current?.seekTime(0);
    setPlaying(true);
    sceneRef.current?.setPlayback(true, speedRef.current);
  }, []);

  const handleScrubDepth = useCallback((xM: number) => {
    setPlaying(false);
    sceneRef.current?.seekDepth(xM);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as BungeeCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_BUNGEE_CONFIG);
    setSpeed(0.5);
    setPlaying(true);
    setActivePreset('front');
    sceneRef.current?.setPlayback(true, 0.5);
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const { metrics } = telemetry;

  // Center dock: TimelineBar + 3 quick critical-point jump chips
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

      <div className="liquid-glass flex items-center gap-1 rounded-full p-1">
        <button
          type="button"
          onClick={() => handleScrubDepth(metrics.l0)}
          className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
            telemetry.nearCritical === 'taut'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-amber-800 hover:bg-amber-500/12'
          }`}
        >
          绷直 l₀
        </button>
        <button
          type="button"
          onClick={() => handleScrubDepth(metrics.xEq)}
          className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
            telemetry.nearCritical === 'eq'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-emerald-800 hover:bg-emerald-500/12'
          }`}
        >
          最大速度
        </button>
        <button
          type="button"
          onClick={() => handleScrubDepth(metrics.xBottom)}
          className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
            telemetry.nearCritical === 'bottom'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'text-rose-800 hover:bg-rose-500/12'
          }`}
        >
          最低点
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (focusMode hides ONLY these labels) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={originRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 opacity-0"
        >
          释放点 O
        </div>

        <div
          ref={tautRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums transition-colors opacity-0 ${
            telemetry.nearCritical === 'taut'
              ? 'bg-amber-600/92 text-white'
              : 'text-amber-800'
          }`}
        >
          l₀ {metrics.l0.toFixed(2)} m
        </div>

        <div
          ref={eqRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums transition-colors opacity-0 ${
            telemetry.nearCritical === 'eq'
              ? 'bg-emerald-600/92 text-white'
              : 'text-emerald-800'
          }`}
        >
          x平衡 v最大
        </div>

        <div
          ref={bottomRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums transition-colors opacity-0 ${
            telemetry.nearCritical === 'bottom'
              ? 'bg-rose-600/92 text-white'
              : 'text-rose-800'
          }`}
        >
          x最底 a&gt;g
        </div>

        <div
          ref={mgRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg {telemetry.mg.toFixed(1)} N
        </div>

        <div
          ref={fElasticRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F弹 {telemetry.fElastic.toFixed(1)} N
        </div>
      </div>

      {/* Compact Floating Desktop 4-Graph Card (top-left below Home button) */}
      <div
        className="hidden sm:block fixed left-6 top-[72px] z-20"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <MiniFourGraphCard
          activeTab={activeGraphTab}
          onSelectTab={setActiveGraphTab}
          config={config}
          telemetry={telemetry}
          onScrubDepth={handleScrubDepth}
        />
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
            onClick={() => updateConfig({ showForces: !config.showForces })}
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
              moduleId="bungee-elastic-cord"
              moduleTitle="蹦极弹性绳下落与四图联动"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <FourGraphSheet
              config={config}
              telemetry={telemetry}
              onScrubDepth={handleScrubDepth}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <ParamsPopover
              config={config}
              metrics={metrics}
              onChange={updateConfig}
              onJumpDepth={handleScrubDepth}
              onDropFromOrigin={handleRestart}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Timeline / Critical Jump Dock */}
      <BottomStageBar
        presets={BUNGEE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerDock}
      />
    </div>
  );
};
