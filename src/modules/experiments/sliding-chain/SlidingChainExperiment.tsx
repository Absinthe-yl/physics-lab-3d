import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Layers,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import {
  computeCriticalFraction,
  INITIAL_SLIDING_CHAIN_CONFIG,
  SLIDING_CHAIN_CAMERA_PRESETS,
  SlidingChainCameraPresetId,
  SlidingChainConfig,
  SlidingChainTelemetry,
  solveSlidingChainAtTime,
} from './physics';
import { SlidingChainLabels, SlidingChainScene } from './SlidingChainScene';

const INITIAL_TELEMETRY = solveSlidingChainAtTime(INITIAL_SLIDING_CHAIN_CONFIG, 0);

interface SlidingChainExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const SlidingChainExperiment: React.FC<SlidingChainExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SlidingChainScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit)
  const comLabelRef = useRef<HTMLDivElement | null>(null);
  const dropLabelRef = useRef<HTMLDivElement | null>(null);
  const angleLabelRef = useRef<HTMLDivElement | null>(null);
  const hangingLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<SlidingChainConfig>(INITIAL_SLIDING_CHAIN_CONFIG);
  const [telemetry, setTelemetry] = useState<SlidingChainTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [activePreset, setActivePreset] = useState<SlidingChainCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new SlidingChainScene(container, INITIAL_SLIDING_CHAIN_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: SlidingChainLabels) => {
        applyProjectedStyle(comLabelRef.current, labels.com);
        applyProjectedStyle(dropLabelRef.current, labels.dropBar);
        applyProjectedStyle(angleLabelRef.current, labels.angle);
        applyProjectedStyle(hangingLabelRef.current, labels.hanging);
      },
      onInitialFractionDrag: (initialFraction) => {
        setPlaying(false);
        setConfig((prev) => ({ ...prev, initialFraction }));
      },
      onTogglePlay: () => {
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

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as SlidingChainCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    setSpeed(1);
    setConfig(INITIAL_SLIDING_CHAIN_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setPlayback(false, 1);
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const applyQuickScenario = useCallback(
    (patch: Partial<SlidingChainConfig>, autoPlay = false) => {
      setPlaying(autoPlay);
      setConfig((prev) => ({ ...prev, ...patch }));
      sceneRef.current?.seekTime(0);
      sceneRef.current?.setPlayback(autoPlay, speedRef.current);
    },
    []
  );

  const kc = computeCriticalFraction(config.angleDeg);

  const centerDock = (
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
          ref={comLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          重心 C ({telemetry.comYM.toFixed(3)} m)
        </div>

        <div
          ref={dropLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums opacity-0"
        >
          Δh<sub>C</sub> {telemetry.comDropM.toFixed(4)} m
        </div>

        <div
          ref={angleLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          θ {config.angleDeg}°
        </div>

        <div
          ref={hangingLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          l {telemetry.hangingLengthM.toFixed(2)} m
        </div>
      </div>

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
                setConfig((prev) => ({
                  ...prev,
                  showEquivalentGhost: !prev.showEquivalentGhost,
                }))
              }
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showEquivalentGhost
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <Layers className="hidden sm:block h-3.5 w-3.5" />
              分段等效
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

          {/* Notes Popover */}
          {activePopover === 'notes' && (
            <div className="flex w-full justify-center sm:justify-end">
              <NotesSheet
                moduleId="sliding-chain"
                moduleTitle="链条滑离斜面"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {/* Data & Energy Conservation Popover */}
          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[360px] sm:w-[346px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900 tabular-nums">
                <div className="mb-3.5 flex items-center justify-between">
                  <div>
                    <span className="text-[15px] font-semibold tracking-tight">
                      重心位移与能量
                    </span>
                    <span
                      className={`ml-2 text-[11.5px] font-semibold ${
                        telemetry.regime === 'equilibrium'
                          ? 'text-emerald-700'
                          : telemetry.regime === 'sliding-left' ||
                              telemetry.regime === 'departed-left'
                            ? 'text-blue-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {telemetry.regimeLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePopover('none')}
                    aria-label="关闭"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Primary Hero Metric: Speed v & COM Drop Δh_C */}
                <div className="grid grid-cols-2 gap-2.5 rounded-2xl bg-slate-900/[0.035] p-3">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      链条速率 v
                    </div>
                    <div className="mt-0.5 text-[24px] font-bold leading-tight tracking-tight text-slate-900">
                      {telemetry.speed.toFixed(3)}
                      <span className="ml-1 text-[12px] font-medium text-slate-500">
                        m/s
                      </span>
                    </div>
                  </div>
                  <div className="border-l border-slate-900/10 pl-3">
                    <div className="text-[11px] font-medium text-slate-500">
                      重心下降 Δh<sub>C</sub>
                    </div>
                    <div className="mt-0.5 text-[24px] font-bold leading-tight tracking-tight text-amber-700">
                      {telemetry.comDropM.toFixed(4)}
                      <span className="ml-1 text-[12px] font-medium text-slate-500">
                        m
                      </span>
                    </div>
                  </div>
                </div>

                {/* v = √(2g Δh_C) Live Verification */}
                <div className="mt-3 rounded-2xl border border-slate-900/[0.06] bg-white/55 px-3.5 py-2.5">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-semibold text-slate-700">
                      重心法验证 v = √(2g Δh<sub>C</sub>)
                    </span>
                    <span className="font-semibold text-emerald-700">
                      {telemetry.theoreticalSpeed.toFixed(3)} m/s
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      当前悬垂比 l / L = {telemetry.hangingFraction.toFixed(3)}
                    </span>
                    <span>
                      临界平衡 k<sub>c</sub> = {telemetry.criticalFraction.toFixed(3)}
                    </span>
                  </div>
                </div>

                {/* Mechanical Energy Conservation */}
                <div className="mt-3 space-y-1.5 border-t border-slate-900/[0.08] pt-3 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">动能 E<sub>k</sub> = ½ m v²</span>
                    <span className="font-semibold text-slate-900">
                      {telemetry.kineticEnergyJ.toFixed(4)} J
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">重力势能 E<sub>p</sub> (顶点为零势能面)</span>
                    <span className="font-semibold text-slate-900">
                      {telemetry.potentialEnergyJ.toFixed(4)} J
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-900/[0.06] pt-1.5">
                    <span className="font-medium text-slate-800">
                      机械能 E<sub>k</sub> + E<sub>p</sub>
                    </span>
                    <span className="font-bold text-slate-900">
                      {telemetry.totalEnergyJ.toFixed(4)} J
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>守恒偏差 |E - E<sub>0</sub>|</span>
                    <span className="font-medium text-emerald-700">
                      {telemetry.energyErrorJ < 1e-5
                        ? '< 10⁻⁵ J'
                        : `${telemetry.energyErrorJ.toExponential(1)} J`}
                    </span>
                  </div>
                </div>

                {/* Quick Classic Scenarios */}
                <div className="mt-3.5 border-t border-slate-900/[0.08] pt-3">
                  <div className="mb-2 text-[11px] font-medium text-slate-500">
                    典型工况一键切换
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickScenario(
                          { lengthM: 1.0, angleDeg: 30, initialFraction: 0.5 },
                          true
                        )
                      }
                      className="rounded-xl bg-slate-900/[0.05] px-2 py-1.5 text-[11.5px] font-medium text-slate-800 transition hover:bg-slate-900/[0.1] cursor-pointer"
                    >
                      半悬滑离
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickScenario(
                          {
                            initialFraction:
                              Math.round(computeCriticalFraction(config.angleDeg) * 10000) /
                              10000,
                          },
                          false
                        )
                      }
                      className="rounded-xl bg-slate-900/[0.05] px-2 py-1.5 text-[11.5px] font-medium text-slate-800 transition hover:bg-slate-900/[0.1] cursor-pointer"
                    >
                      临界平衡
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickScenario(
                          {
                            initialFraction: Math.max(
                              0.15,
                              Math.round((kc - 0.14) * 100) / 100
                            ),
                          },
                          true
                        )
                      }
                      className="rounded-xl bg-slate-900/[0.05] px-2 py-1.5 text-[11.5px] font-medium text-slate-800 transition hover:bg-slate-900/[0.1] cursor-pointer"
                    >
                      回滑斜面
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Parameters Popover */}
          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[318px] rounded-[26px] p-4 sm:p-5 text-slate-900 tabular-nums">
                <div className="mb-3.5 flex items-center justify-between">
                  <span className="text-[15px] font-semibold tracking-tight">
                    装置参数
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="flex rounded-full bg-slate-900/[0.06] p-0.5 text-[11px] font-medium">
                      {([10, 9.8] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setConfig((prev) => ({ ...prev, gravity: g }))}
                          className={`rounded-full px-2.5 py-0.5 transition cursor-pointer ${
                            config.gravity === g
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          g={g}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePopover('none')}
                      aria-label="关闭"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">链条总长 L</span>
                      <span className="font-semibold text-slate-900">
                        {config.lengthM.toFixed(2)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.6}
                      max={2.0}
                      step={0.05}
                      value={config.lengthM}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          lengthM: parseFloat(e.target.value),
                        }))
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">链条质量 m</span>
                      <span className="font-semibold text-slate-900">
                        {config.massKg.toFixed(1)} kg
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.5}
                      max={3.0}
                      step={0.1}
                      value={config.massKg}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          massKg: parseFloat(e.target.value),
                        }))
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">斜面倾角 θ</span>
                      <span className="font-semibold text-slate-900">
                        {config.angleDeg}°
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={15}
                      max={60}
                      step={1}
                      value={config.angleDeg}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          angleDeg: parseInt(e.target.value, 10),
                        }))
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-700">
                        初始悬垂比 k<sub>0</sub> = l<sub>0</sub> / L
                      </span>
                      <span className="font-semibold text-amber-700">
                        {config.initialFraction.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0.15}
                      max={0.85}
                      step={0.01}
                      value={config.initialFraction}
                      onChange={(e) => {
                        setPlaying(false);
                        sceneRef.current?.setPlayback(false, speedRef.current);
                        sceneRef.current?.seekTime(0);
                        setConfig((prev) => ({
                          ...prev,
                          initialFraction: parseFloat(e.target.value),
                        }));
                      }}
                    />
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>临界点 k<sub>c</sub> = {kc.toFixed(3)}</span>
                      <span>l<sub>0</sub> = {(config.initialFraction * config.lengthM).toFixed(2)} m</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Timeline Dock */}
      <BottomStageBar
        presets={SLIDING_CHAIN_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerDock}
      />
    </div>
  );
};
