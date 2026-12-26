import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  MoveHorizontal,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import {
  ConnectedBodiesLabels,
  ConnectedBodiesScene,
} from './ConnectedBodiesScene';
import { solveConnectedAtTime } from './physics';
import {
  CONNECTED_BODIES_CAMERA_PRESETS,
  ConnectedBodiesCameraPresetId,
  ConnectedBodiesConfig,
  ConnectedBodiesTelemetry,
  ConnectedTopology,
  F1_MAX,
  F1_MIN,
  F2_MAX,
  F2_MIN,
  GRAVITY,
  INITIAL_CONNECTED_BODIES_CONFIG,
  M_MAX,
  M_MIN,
  MU_MAX,
  MU_MIN,
} from './types';

const INITIAL_TELEMETRY = solveConnectedAtTime(
  INITIAL_CONNECTED_BODIES_CONFIG,
  0
);

const TOPOLOGY_OPTIONS: { id: ConnectedTopology; label: string }[] = [
  { id: 'push', label: '水平推挤' },
  { id: 'rope', label: '轻绳拉动' },
  { id: 'pulley', label: '跨滑轮' },
];

interface ConnectedBodiesViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const ConnectedBodiesView: React.FC<ConnectedBodiesViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ConnectedBodiesScene | null>(null);

  // 60fps imperative DOM refs for 3D floating labels
  const f1ExtRef = useRef<HTMLDivElement | null>(null);
  const f2ExtRef = useRef<HTMLDivElement | null>(null);
  const fricTotRef = useRef<HTMLDivElement | null>(null);
  const fric1Ref = useRef<HTMLDivElement | null>(null);
  const fric2Ref = useRef<HTMLDivElement | null>(null);
  const int1Ref = useRef<HTMLDivElement | null>(null);
  const int2Ref = useRef<HTMLDivElement | null>(null);
  const accelWholeRef = useRef<HTMLDivElement | null>(null);
  const accel1Ref = useRef<HTMLDivElement | null>(null);
  const accel2Ref = useRef<HTMLDivElement | null>(null);
  const systemTagRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<ConnectedBodiesConfig>(
    INITIAL_CONNECTED_BODIES_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<ConnectedBodiesTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [activePreset, setActivePreset] =
    useState<ConnectedBodiesCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'data' | 'params'
  >('none');

  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new ConnectedBodiesScene(
      container,
      INITIAL_CONNECTED_BODIES_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: ConnectedBodiesLabels) => {
          applyProjectedStyle(f1ExtRef.current, labels.f1Ext);
          applyProjectedStyle(f2ExtRef.current, labels.f2Ext);
          applyProjectedStyle(fricTotRef.current, labels.frictionTotal);
          applyProjectedStyle(fric1Ref.current, labels.friction1);
          applyProjectedStyle(fric2Ref.current, labels.friction2);
          applyProjectedStyle(int1Ref.current, labels.internal1);
          applyProjectedStyle(int2Ref.current, labels.internal2);
          applyProjectedStyle(accelWholeRef.current, labels.accelWhole);
          applyProjectedStyle(accel1Ref.current, labels.accel1);
          applyProjectedStyle(accel2Ref.current, labels.accel2);
          applyProjectedStyle(systemTagRef.current, labels.systemTag);
        },
        onForceChange: (which, valueN) => {
          setConfig((prev) =>
            which === 'F1' ? { ...prev, F1: valueN } : { ...prev, F2: valueN }
          );
        },
        onToggleIsolatedView: () => {
          setConfig((prev) => ({ ...prev, isolatedView: !prev.isolatedView }));
        },
        onPlaybackEnd: () => {
          setPlaying(false);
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
    const id = presetId as ConnectedBodiesCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleSelectTopology = useCallback((topology: ConnectedTopology) => {
    setPlaying(false);
    sceneRef.current?.setPlayback(false, speedRef.current);
    sceneRef.current?.seekTime(0);
    setConfig((prev) => ({
      ...prev,
      topology,
      F1: topology === 'rope' ? 25 : 24,
      F2: topology === 'push' ? 6 : 0,
    }));
  }, []);

  const handleDemoMuIndependent = useCallback(() => {
    setConfig((prev) => {
      const nextMu = prev.mu < 0.2 ? 0.3 : 0.0;
      if (prev.topology === 'pulley') {
        return {
          ...prev,
          topology: 'push',
          m1: 2.0,
          m2: 3.0,
          F1: 28.0,
          F2: 4.0,
          mu: nextMu,
        };
      }
      if (prev.topology === 'push') {
        // Ensure driving force exceeds max static friction at mu = 0.3 so sliding persists
        const minDrive = 0.3 * (prev.m1 + prev.m2) * GRAVITY + 6;
        const F1 =
          prev.F1 - prev.F2 > minDrive
            ? prev.F1
            : Math.min(F1_MAX, Math.ceil((prev.F2 + minDrive) * 2) / 2);
        return { ...prev, F1, mu: nextMu };
      }
      const minDrive = 0.3 * (prev.m1 + prev.m2) * GRAVITY + 6;
      const F1 =
        prev.F1 > minDrive
          ? prev.F1
          : Math.min(F1_MAX, Math.ceil(minDrive * 2) / 2);
      return { ...prev, F1, mu: nextMu };
    });
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    setSpeed(1);
    setConfig(INITIAL_CONNECTED_BODIES_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setPlayback(false, 1);
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const f1LabelText =
    config.topology === 'pulley'
      ? `m₂g ${(config.m2 * GRAVITY).toFixed(1)} N`
      : config.topology === 'rope'
        ? `F ${config.F1.toFixed(1)} N`
        : `F₁ ${config.F1.toFixed(1)} N`;

  const internal1Text =
    config.topology === 'push'
      ? `N₂₁ ${telemetry.internalForce.toFixed(1)} N`
      : `T₁ ${telemetry.internalForce.toFixed(1)} N`;

  const internal2Text =
    config.topology === 'push'
      ? `N₁₂ ${telemetry.internalForce.toFixed(1)} N`
      : `T₂ ${telemetry.internalForce.toFixed(1)} N`;

  const totalFrictionMag = Math.abs(telemetry.f1 + telemetry.f2);
  const mSum = config.m1 + config.m2;
  const m1Pct = (config.m1 / mSum) * 100;
  const m2Pct = (config.m2 / mSum) * 100;

  const allocationSummary =
    config.topology === 'rope'
      ? `T / F = m₁ / (m₁ + m₂) = ${m1Pct.toFixed(0)}%`
      : config.topology === 'push' && config.F2 < 0.05
        ? `N / F₁ = m₂ / (m₁ + m₂) = ${m2Pct.toFixed(0)}%`
        : config.topology === 'push'
          ? `N = ${m2Pct.toFixed(0)}% F₁ + ${m1Pct.toFixed(0)}% F₂`
          : `m₁ 占 ${m1Pct.toFixed(0)}%  m₂ 占 ${m2Pct.toFixed(0)}%`;

  const centerDock = (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <div className="liquid-glass pointer-events-auto flex h-9 sm:h-10 items-center rounded-full p-1 text-[11.5px] sm:text-[12px] font-medium">
        {TOPOLOGY_OPTIONS.map((opt) => {
          const active = config.topology === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelectTopology(opt.id)}
              className={`h-full rounded-full px-2.5 sm:px-3 transition-all cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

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
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (hidden ONLY when focusMode is active) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={systemTagRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-sky-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          整体 m₁ + m₂
        </div>

        <div
          ref={f1ExtRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {f1LabelText}
        </div>

        <div
          ref={f2ExtRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-orange-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F₂ {config.F2.toFixed(1)} N
        </div>

        <div
          ref={fricTotRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          f总 {totalFrictionMag.toFixed(1)} N
        </div>

        <div
          ref={fric1Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          f₁ {Math.abs(telemetry.f1).toFixed(1)} N
        </div>

        <div
          ref={fric2Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          f₂ {Math.abs(telemetry.f2).toFixed(1)} N
        </div>

        <div
          ref={int1Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {internal1Text}
        </div>

        <div
          ref={int2Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {internal2Text}
        </div>

        <div
          ref={accelWholeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-700/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          a {Math.abs(telemetry.a).toFixed(2)} m/s²
        </div>

        <div
          ref={accel1Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 tabular-nums opacity-0"
        >
          a {Math.abs(telemetry.a).toFixed(2)} m/s²
        </div>

        <div
          ref={accel2Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 tabular-nums opacity-0"
        >
          a {Math.abs(telemetry.a).toFixed(2)} m/s²
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (ALWAYS visible even in focusMode) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Prominent 整体法 | 隔离法 segmented toggle */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center rounded-full p-1 text-[12px] sm:text-[12.5px] font-semibold">
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => ({ ...prev, isolatedView: false }))
              }
              className={`h-full rounded-full px-3 transition-all cursor-pointer ${
                !config.isolatedView
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              整体法
            </button>
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => ({ ...prev, isolatedView: true }))
              }
              className={`h-full rounded-full px-3 transition-all cursor-pointer ${
                config.isolatedView
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              隔离法
            </button>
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

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="connected-bodies"
              moduleTitle="连接体内力模型"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data & Whole/Isolated Equations Sheet */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[392px] sm:w-[384px] max-h-[calc(100dvh-118px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-semibold tracking-tight text-slate-900">
                    内力与受力方程
                  </span>
                  {telemetry.muIndependent && (
                    <span className="rounded-full bg-emerald-600/12 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                      与 μ 无关
                    </span>
                  )}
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

              {/* Primary Hero Metrics */}
              <div className="mb-3 grid grid-cols-2 gap-2.5">
                <div className="rounded-[20px] bg-white/75 p-3.5 ring-1 ring-white/90">
                  <div className="text-[11px] font-medium text-emerald-700">
                    内力 {telemetry.internalSymbol}
                  </div>
                  <div className="mt-1 text-[26px] font-bold leading-none tracking-tight text-slate-900 tabular-nums">
                    {telemetry.internalForce.toFixed(2)}
                    <span className="ml-1 text-[13px] font-semibold text-slate-500">
                      N
                    </span>
                  </div>
                </div>

                <div className="rounded-[20px] bg-white/75 p-3.5 ring-1 ring-white/90">
                  <div className="text-[11px] font-medium text-sky-700">
                    共同加速度 a
                  </div>
                  <div className="mt-1 text-[26px] font-bold leading-none tracking-tight text-slate-900 tabular-nums">
                    {Math.abs(telemetry.a).toFixed(2)}
                    <span className="ml-1 text-[13px] font-semibold text-slate-500">
                      m/s²
                    </span>
                  </div>
                </div>
              </div>

              {/* Two-Step Whole -> Isolated Breakdown */}
              <div className="space-y-2">
                <div className="rounded-[18px] bg-white/65 px-3.5 py-2.5 ring-1 ring-sky-600/15">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-sky-700">
                    <span>第一步 整体法求加速度</span>
                    <span className="tabular-nums text-slate-500">
                      μ = {config.mu.toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-1 text-[12.5px] font-semibold text-slate-900 tabular-nums">
                    {telemetry.wholeEquation}
                  </div>
                </div>

                <div className="rounded-[18px] bg-white/65 px-3.5 py-2.5 ring-1 ring-emerald-600/15">
                  <div className="text-[11px] font-semibold text-emerald-700">
                    第二步 隔离法求内力
                  </div>
                  <div className="mt-1 text-[12.5px] font-semibold text-slate-900 tabular-nums">
                    {telemetry.isolatedEquation}
                  </div>
                  <div className="mt-1.5 border-t border-slate-900/[0.06] pt-1.5 text-[12.5px] font-bold text-emerald-700 tabular-nums">
                    {telemetry.internalFormula}
                  </div>
                </div>
              </div>

              {/* Mass Distribution Ratio Bar */}
              <div className="mt-3 rounded-[18px] bg-white/65 px-3.5 py-2.5 ring-1 ring-white/85">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-slate-600">质量分配比例</span>
                  <span className="text-emerald-700 tabular-nums">
                    {allocationSummary}
                  </span>
                </div>
                <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className="bg-rose-600 transition-all duration-200"
                    style={{ width: `${m1Pct}%` }}
                  />
                  <div
                    className="bg-blue-600 transition-all duration-200"
                    style={{ width: `${m2Pct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold tabular-nums">
                  <span className="text-rose-700">
                    m₁ {config.m1.toFixed(1)} kg ({m1Pct.toFixed(0)}%)
                  </span>
                  <span className="text-blue-700">
                    m₂ {config.m2.toFixed(1)} kg ({m2Pct.toFixed(0)}%)
                  </span>
                </div>
              </div>

              {/* One-Click Demo μ Independence */}
              <button
                type="button"
                onClick={handleDemoMuIndependent}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                演示 μ 无关 (切换 μ = {config.mu < 0.2 ? '0.30' : '0.00'})
              </button>

              {/* Secondary Compact Telemetry Row */}
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-900/[0.07] pt-3 text-center">
                <div>
                  <div className="text-[10.5px] text-slate-500">摩擦力 f₁</div>
                  <div className="mt-0.5 text-[13px] font-semibold text-slate-800 tabular-nums">
                    {Math.abs(telemetry.f1).toFixed(1)} N
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] text-slate-500">
                    {config.topology === 'pulley' ? '重力 m₂g' : '摩擦力 f₂'}
                  </div>
                  <div className="mt-0.5 text-[13px] font-semibold text-slate-800 tabular-nums">
                    {config.topology === 'pulley'
                      ? `${(config.m2 * GRAVITY).toFixed(1)} N`
                      : `${Math.abs(telemetry.f2).toFixed(1)} N`}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] text-slate-500">当前速度 v</div>
                  <div className="mt-0.5 text-[13px] font-semibold text-slate-800 tabular-nums">
                    {Math.abs(telemetry.v).toFixed(2)} m/s
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Parameters Popover */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[360px] sm:w-[344px] max-h-[calc(100dvh-118px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[15px] font-semibold tracking-tight text-slate-900">
                  装置参数
                </span>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Sliders */}
              <div className="space-y-3.5">
                <div>
                  <div className="mb-1 flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-rose-700">物块质量 m₁</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {config.m1.toFixed(1)} kg
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={M_MIN}
                    max={M_MAX}
                    step={0.5}
                    value={config.m1}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        m1: parseFloat(e.target.value),
                      }))
                    }
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-blue-700">物块质量 m₂</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {config.m2.toFixed(1)} kg
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={M_MIN}
                    max={M_MAX}
                    step={0.5}
                    value={config.m2}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        m2: parseFloat(e.target.value),
                      }))
                    }
                  />
                </div>

                {config.topology !== 'pulley' && (
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-amber-700">
                        {config.topology === 'push' ? '左侧推力 F₁' : '水平拉力 F'}
                      </span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {config.F1.toFixed(1)} N
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={F1_MIN}
                      max={F1_MAX}
                      step={0.5}
                      value={config.F1}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          F1: parseFloat(e.target.value),
                        }))
                      }
                    />
                  </div>
                )}

                {config.topology === 'push' && (
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-orange-700">右侧推力 F₂</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {config.F2.toFixed(1)} N
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={F2_MIN}
                      max={F2_MAX}
                      step={0.5}
                      value={config.F2}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          F2: parseFloat(e.target.value),
                        }))
                      }
                    />
                  </div>
                )}

                <div>
                  <div className="mb-1 flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-slate-700">动摩擦因数 μ</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {config.mu.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={MU_MIN}
                    max={MU_MAX}
                    step={0.02}
                    value={config.mu}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        mu: parseFloat(e.target.value),
                      }))
                    }
                  />
                </div>
              </div>

              {/* Quick Classic Presets */}
              <div className="mt-4 border-t border-slate-900/[0.07] pt-3">
                <div className="mb-2 text-[11px] font-medium text-slate-500">
                  经典对比情景
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        topology: 'push',
                        m1: 2,
                        m2: 3,
                        F1: 24,
                        F2: 6,
                        mu: 0.1,
                        isolatedView: true,
                      }))
                    }
                    className="rounded-xl bg-white/75 px-2.5 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.06] transition hover:bg-white cursor-pointer"
                  >
                    双力对推隔离
                  </button>
                  <button
                    type="button"
                    onClick={handleDemoMuIndependent}
                    className="rounded-xl bg-white/75 px-2.5 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.06] transition hover:bg-white cursor-pointer"
                  >
                    切换 μ 验证不变
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        topology: 'rope',
                        m1: 2,
                        m2: 3,
                        F1: 25,
                        F2: 0,
                        mu: 0.1,
                        isolatedView: true,
                      }))
                    }
                    className="rounded-xl bg-white/75 px-2.5 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.06] transition hover:bg-white cursor-pointer"
                  >
                    轻绳拉动内力
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        topology: 'pulley',
                        m1: 3,
                        m2: 2,
                        mu: 0.2,
                        isolatedView: true,
                      }))
                    }
                    className="rounded-xl bg-white/75 px-2.5 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.06] transition hover:bg-white cursor-pointer"
                  >
                    跨滑轮连接体
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets, Mode Switcher & Timeline Dock */}
      <BottomStageBar
        presets={CONNECTED_BODIES_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerDock}
      />
    </div>
  );
};
