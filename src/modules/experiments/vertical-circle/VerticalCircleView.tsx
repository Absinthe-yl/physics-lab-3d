import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  MoveUpRight,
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
  buildTelemetry,
  computeCriticalSpeeds,
  sampleSimulationAtTime,
  simulateVerticalCircle,
} from './physics';
import {
  CONSTRAINT_MODE_LABELS,
  ConstraintMode,
  FIELD_RATIO_MAX,
  FIELD_RATIO_MIN,
  GRAVITY_G,
  INITIAL_VERTICAL_CIRCLE_CONFIG,
  MASS_MAX_KG,
  MASS_MIN_KG,
  RADIUS_MAX_M,
  RADIUS_MIN_M,
  SPEED_MAX_MS,
  SPEED_MIN_MS,
  VERTICAL_CIRCLE_CAMERA_PRESETS,
  VerticalCircleCameraPresetId,
  VerticalCircleConfig,
  VerticalCircleTelemetry,
} from './types';
import { VerticalCircleLabels, VerticalCircleScene } from './VerticalCircleScene';

const INITIAL_SIM = simulateVerticalCircle(INITIAL_VERTICAL_CIRCLE_CONFIG);
const INITIAL_TELEMETRY = buildTelemetry(
  INITIAL_SIM,
  sampleSimulationAtTime(INITIAL_SIM, 0)
);

interface VerticalCircleViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const MODE_LIST: ConstraintMode[] = ['string', 'rod', 'track'];

export const VerticalCircleView: React.FC<VerticalCircleViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<VerticalCircleScene | null>(null);

  // 60fps imperative DOM label refs (zero React re-renders during orbit/motion)
  const velLabelRef = useRef<HTMLDivElement | null>(null);
  const tenLabelRef = useRef<HTMLDivElement | null>(null);
  const gravLabelRef = useRef<HTMLDivElement | null>(null);
  const detachLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<VerticalCircleConfig>(
    INITIAL_VERTICAL_CIRCLE_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<VerticalCircleTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [activePreset, setActivePreset] =
    useState<VerticalCircleCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'data' | 'params'
  >('none');

  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new VerticalCircleScene(
      container,
      INITIAL_VERTICAL_CIRCLE_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: VerticalCircleLabels) => {
          applyProjectedStyle(velLabelRef.current, labels.velocity);
          applyProjectedStyle(tenLabelRef.current, labels.tension);
          applyProjectedStyle(gravLabelRef.current, labels.gravity);
          applyProjectedStyle(detachLabelRef.current, labels.detachPoint);
        },
        onDragAngle: (angleDeg) => {
          setPlaying(false);
          setConfig((prev) =>
            prev.releaseAngleDeg === angleDeg
              ? prev
              : { ...prev, releaseAngleDeg: angleDeg }
          );
        },
        onDragSpeed: (v0) => {
          setPlaying(false);
          setConfig((prev) =>
            Math.abs(prev.v0 - v0) < 0.05 ? prev : { ...prev, v0 }
          );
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
    const id = presetId as VerticalCircleCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    setSpeed(1);
    setConfig(INITIAL_VERTICAL_CIRCLE_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setPlayback(false, 1);
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const applyDemoPreset = useCallback(
    (patch: Partial<VerticalCircleConfig>, autoPlay = true) => {
      setConfig((prev) => ({ ...prev, ...patch }));
      sceneRef.current?.seekTime(0);
      if (autoPlay) {
        setPlaying(true);
        sceneRef.current?.setPlayback(true, speedRef.current);
      } else {
        setPlaying(false);
        sceneRef.current?.setPlayback(false, speedRef.current);
      }
    },
    []
  );

  // Compute exact critical speeds for zero-field preset buttons under current R
  const stringCrit = computeCriticalSpeeds('string', config.radiusM, GRAVITY_G);
  const rodCrit = computeCriticalSpeeds('rod', config.radiusM, GRAVITY_G);

  const tensionLabelText = telemetry.detached
    ? '脱离 T 0 N'
    : telemetry.tensionN >= 0
      ? `${config.mode === 'track' ? '外轨压 N' : '拉力 T'} ${telemetry.tensionN.toFixed(1)} N`
      : `${config.mode === 'track' ? '内轨支 N' : '支持力 N'} ${Math.abs(telemetry.tensionN).toFixed(1)} N`;

  const tensionBadgeClass = telemetry.detached
    ? 'bg-orange-600/90 text-white'
    : telemetry.tensionN >= 0
      ? 'bg-rose-600/90 text-white'
      : 'bg-emerald-600/90 text-white';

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

      <div className="liquid-glass flex items-center gap-0.5 rounded-full p-1">
        {MODE_LIST.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setConfig((prev) => ({ ...prev, mode: m }));
              sceneRef.current?.seekTime(0);
            }}
            className={`rounded-full px-3 py-1 text-[12px] font-medium transition-all duration-200 cursor-pointer ${
              config.mode === m
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {CONSTRAINT_MODE_LABELS[m]}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Imperative 2D Labels (Tailwind opacity-0 avoids inline conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={velLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v {telemetry.speed.toFixed(2)} m/s
        </div>

        <div
          ref={tenLabelRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md tabular-nums opacity-0 ${tensionBadgeClass}`}
        >
          {tensionLabelText}
        </div>

        <div
          ref={gravLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          mg {(config.massKg * 9.8).toFixed(1)} N
        </div>

        <div
          ref={detachLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-orange-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          脱离点 θ {telemetry.detachAngleDeg?.toFixed(0) ?? '--'}°
        </div>
      </div>

      {/* Top-Right Floating Liquid-Glass Controls */}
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
            onClick={() =>
              setConfig((prev) => ({ ...prev, showVectors: !prev.showVectors }))
            }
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

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="vertical-circle"
              moduleTitle="水流星与竖直圆周运动"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data Sheet */}
        {activePopover === 'data' && (
          <div className="pointer-events-auto w-full max-w-[340px] liquid-glass-sheet rounded-3xl p-4 text-slate-800">
            <div className="mb-3 flex items-center justify-between border-b border-slate-900/[0.07] pb-2.5">
              <span className="text-[13.5px] font-semibold text-slate-900">
                实时动力学数据
              </span>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭数据面板"
                className="flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-900 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Primary KPIs */}
            <div className="grid grid-cols-2 gap-2.5 mb-3">
              <div className="rounded-2xl bg-white/55 px-3 py-2.5">
                <div className="text-[11px] font-medium text-slate-500">
                  瞬时速率 v
                </div>
                <div className="mt-0.5 text-[20px] font-bold tracking-tight text-blue-700 tabular-nums">
                  {telemetry.speed.toFixed(2)}
                  <span className="ml-1 text-[11px] font-medium text-slate-500">
                    m/s
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-white/55 px-3 py-2.5">
                <div className="text-[11px] font-medium text-slate-500">
                  {telemetry.detached
                    ? '脱离轨道'
                    : telemetry.tensionN >= 0
                      ? '向心拉力 T'
                      : '向外支持力 N'}
                </div>
                <div
                  className={`mt-0.5 text-[20px] font-bold tracking-tight tabular-nums ${
                    telemetry.detached
                      ? 'text-orange-600'
                      : telemetry.tensionN >= 0
                        ? 'text-rose-600'
                        : 'text-emerald-600'
                  }`}
                >
                  {Math.abs(telemetry.tensionN).toFixed(2)}
                  <span className="ml-1 text-[11px] font-medium text-slate-500">
                    N
                  </span>
                </div>
              </div>
            </div>

            {/* Secondary structured telemetry rows */}
            <div className="space-y-1.5 text-[12px]">
              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">当前位置角 θ</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {telemetry.angleDeg.toFixed(1)}°
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">最高点临界速率 v临</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {telemetry.vTopCritical.toFixed(2)} m/s
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">最低点过顶临界 v底临</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {telemetry.vBottomCritical.toFixed(2)} m/s
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">
                  {telemetry.completesCircle ? '底顶弹力差 ΔF (6mg等效)' : '弹力极差 ΔF'}
                </span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {telemetry.deltaF.toFixed(2)} N
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">动能 Ek / 势能 Ep</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {telemetry.energyK.toFixed(2)} J / {telemetry.energyP.toFixed(2)} J
                </span>
              </div>

              {config.fieldRatio > 0.005 && (
                <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                  <span className="text-amber-700">等效重力 g等效 / 偏角</span>
                  <span className="font-semibold text-amber-700 tabular-nums">
                    {telemetry.gEff.toFixed(2)} m/s² / {telemetry.eqAngleDeg.toFixed(1)}°
                  </span>
                </div>
              )}

              {telemetry.detachAngleDeg !== null && (
                <div className="flex items-center justify-between py-1">
                  <span className="text-orange-600">脱离轨道角度</span>
                  <span className="font-semibold text-orange-600 tabular-nums">
                    {telemetry.detachAngleDeg.toFixed(1)}°
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Params Popover */}
        {activePopover === 'params' && (
          <div className="pointer-events-auto w-full max-w-[340px] liquid-glass-sheet rounded-3xl p-4 text-slate-800">
            <div className="mb-3 flex items-center justify-between border-b border-slate-900/[0.07] pb-2.5">
              <span className="text-[13.5px] font-semibold text-slate-900">
                实验参数与典型场景
              </span>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                aria-label="关闭参数面板"
                className="flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-900 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Constraint Mode Segmented Selector */}
            <div className="mb-3.5 flex items-center rounded-full bg-slate-900/[0.06] p-1">
              {MODE_LIST.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setConfig((prev) => ({ ...prev, mode: m }));
                    sceneRef.current?.seekTime(0);
                  }}
                  className={`flex-1 rounded-full py-1.5 text-[12px] font-semibold transition cursor-pointer ${
                    config.mode === m
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {CONSTRAINT_MODE_LABELS[m]}
                </button>
              ))}
            </div>

            {/* Parameter Sliders */}
            <div className="space-y-3 text-[12px]">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">轨道半径 R</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {config.radiusM.toFixed(2)} m
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={RADIUS_MIN_M}
                  max={RADIUS_MAX_M}
                  step={0.05}
                  value={config.radiusM}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      radiusM: parseFloat(e.target.value),
                    }))
                  }
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">小球质量 m</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {config.massKg.toFixed(2)} kg
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={MASS_MIN_KG}
                  max={MASS_MAX_KG}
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
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">初速度 v₀</span>
                  <span className="font-semibold text-blue-700 tabular-nums">
                    {config.v0.toFixed(1)} m/s
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={SPEED_MIN_MS}
                  max={SPEED_MAX_MS}
                  step={0.1}
                  value={config.v0}
                  onChange={(e) => {
                    sceneRef.current?.seekTime(0);
                    setConfig((prev) => ({
                      ...prev,
                      v0: parseFloat(e.target.value),
                    }));
                  }}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">水平电场 qE / mg</span>
                  <span className="font-semibold text-amber-700 tabular-nums">
                    {config.fieldRatio.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={FIELD_RATIO_MIN}
                  max={FIELD_RATIO_MAX}
                  step={0.05}
                  value={config.fieldRatio}
                  onChange={(e) => {
                    sceneRef.current?.seekTime(0);
                    setConfig((prev) => ({
                      ...prev,
                      fieldRatio: parseFloat(e.target.value),
                    }));
                  }}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">释放角 θ₀</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {config.releaseAngleDeg.toFixed(0)}°
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={-180}
                  max={180}
                  step={5}
                  value={config.releaseAngleDeg}
                  onChange={(e) => {
                    sceneRef.current?.seekTime(0);
                    setConfig((prev) => ({
                      ...prev,
                      releaseAngleDeg: parseFloat(e.target.value),
                    }));
                  }}
                />
              </div>
            </div>

            {/* Quick Demo Presets */}
            <div className="mt-4 border-t border-slate-900/[0.07] pt-3">
              <div className="mb-2 text-[11px] font-semibold text-slate-500">
                典型演示场景
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    applyDemoPreset({
                      mode: 'string',
                      releaseAngleDeg: 0,
                      fieldRatio: 0,
                      v0: Math.round((stringCrit.vBottomCritical + 0.08) * 10) / 10,
                    })
                  }
                  className="rounded-xl bg-white/65 px-2.5 py-2 text-left text-[11.5px] font-semibold text-slate-800 transition hover:bg-white cursor-pointer"
                >
                  恰过最高点 √(5gR)
                </button>

                <button
                  type="button"
                  onClick={() =>
                    applyDemoPreset({
                      mode: 'string',
                      releaseAngleDeg: 0,
                      fieldRatio: 0,
                      v0: Math.round(stringCrit.vBottomCritical * 0.84 * 10) / 10,
                    })
                  }
                  className="rounded-xl bg-white/65 px-2.5 py-2 text-left text-[11.5px] font-semibold text-orange-700 transition hover:bg-white cursor-pointer"
                >
                  中途脱离斜抛
                </button>

                <button
                  type="button"
                  onClick={() =>
                    applyDemoPreset({
                      mode: 'rod',
                      releaseAngleDeg: 0,
                      fieldRatio: 0,
                      v0: Math.round((rodCrit.vBottomCritical + 0.12) * 10) / 10,
                    })
                  }
                  className="rounded-xl bg-white/65 px-2.5 py-2 text-left text-[11.5px] font-semibold text-emerald-700 transition hover:bg-white cursor-pointer"
                >
                  轻杆零速过顶
                </button>

                <button
                  type="button"
                  onClick={() =>
                    applyDemoPreset({
                      mode: 'string',
                      releaseAngleDeg: 37,
                      fieldRatio: 0.75,
                      v0: 7.9,
                    })
                  }
                  className="rounded-xl bg-white/65 px-2.5 py-2 text-left text-[11.5px] font-semibold text-amber-700 transition hover:bg-white cursor-pointer"
                >
                  等效重力场
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Timeline Dock */}
      <BottomStageBar
        presets={VERTICAL_CIRCLE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerDock}
      />
    </div>
  );
};
