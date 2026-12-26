import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { CollisionLabels, CollisionScene } from './CollisionScene';
import { solveCollisionAtTime } from './physics';
import {
  COLLISION_CAMERA_PRESETS,
  COLLISION_PRESETS,
  CollisionCameraPresetId,
  CollisionConfig,
  CollisionMode,
  CollisionTelemetry,
  INITIAL_COLLISION_CONFIG,
} from './types';

const INITIAL_TELEMETRY = solveCollisionAtTime(INITIAL_COLLISION_CONFIG, 0);

const MODE_OPTIONS: { value: CollisionMode; label: string; shortLabel: string }[] = [
  { value: 'elastic', label: '弹性碰撞', shortLabel: '弹性' },
  { value: 'inelastic', label: '完全非弹性', shortLabel: '完全非弹性' },
  { value: 'spring', label: '弹簧类碰撞', shortLabel: '弹簧' },
];

interface CollisionViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const CollisionView: React.FC<CollisionViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CollisionScene | null>(null);

  // 60fps imperative DOM badges (Tailwind opacity-0 avoids inline conflict)
  const v1BadgeRef = useRef<HTMLDivElement | null>(null);
  const v2BadgeRef = useRef<HTMLDivElement | null>(null);
  const epBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<CollisionConfig>(INITIAL_COLLISION_CONFIG);
  const [telemetry, setTelemetry] = useState<CollisionTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [activePreset, setActivePreset] = useState<CollisionCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new CollisionScene(container, INITIAL_COLLISION_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: CollisionLabels) => {
        applyProjectedStyle(v1BadgeRef.current, labels.v1);
        applyProjectedStyle(v2BadgeRef.current, labels.v2);
        applyProjectedStyle(epBadgeRef.current, labels.springEp);
      },
      onDragPositions: (x1Init, x2Init) => {
        setConfig((prev) => ({ ...prev, x1Init, x2Init }));
      },
      onDragVelocity: (which, value) => {
        setConfig((prev) =>
          which === 1 ? { ...prev, v1: value } : { ...prev, v2: value }
        );
      },
      onPlaybackEnd: () => {
        setPlaying(false);
      },
      onPauseForDrag: () => {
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
    setPlaying((curr) => {
      sceneRef.current?.setPlayback(curr, nextSpeed);
      return curr;
    });
  }, []);

  const handleRestart = useCallback(() => {
    sceneRef.current?.seekTime(0);
    setPlaying(true);
    sceneRef.current?.setPlayback(true, speedRef.current);
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as CollisionCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleModeChange = useCallback((mode: CollisionMode) => {
    setPlaying(false);
    sceneRef.current?.setPlayback(false, speedRef.current);
    sceneRef.current?.seekTime(0);
    setConfig((prev) => ({ ...prev, mode }));
  }, []);

  const handleApplyTextbookPreset = useCallback((patch: Partial<CollisionConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
    sceneRef.current?.seekTime(0);
    setPlaying(true);
    sceneRef.current?.setPlayback(true, speedRef.current);
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    setSpeed(1);
    setConfig(INITIAL_COLLISION_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setPlayback(false, 1);
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const updateParam = useCallback((patch: Partial<CollisionConfig>) => {
    setPlaying(false);
    sceneRef.current?.setPlayback(false, speedRef.current);
    sceneRef.current?.seekTime(0);
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  // Energy bar percentages relative to initial kinetic energy
  const eScale = Math.max(telemetry.eInitial, 0.001);
  const ek1Pct = Math.min(100, (telemetry.ek1 / eScale) * 100);
  const ek2Pct = Math.min(100, (telemetry.ek2 / eScale) * 100);
  const epPct = Math.min(100, (telemetry.epSpring / eScale) * 100);
  const lossPct = Math.min(100, (telemetry.eLoss / eScale) * 100);

  const phaseText = !telemetry.willCollide
    ? '两滑块不相撞'
    : telemetry.phase === 'before'
      ? '碰前接近'
      : telemetry.phase === 'contact'
        ? config.mode === 'spring'
          ? '弹簧相互作用'
          : '共速结合运动'
        : '碰后分离';

  const centerDock = (
    <div className="flex flex-col md:flex-row items-center justify-center gap-2">
      <div className="liquid-glass flex items-center gap-0.5 rounded-full p-1">
        {MODE_OPTIONS.map((opt) => {
          const active = config.mode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleModeChange(opt.value)}
              className={`rounded-full px-3 py-1 text-[12px] font-medium transition cursor-pointer ${
                active
                  ? 'liquid-glass-active text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.shortLabel}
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

      {/* 3D-Tracked Liquid Glass Badges */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={v1BadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          v₁ {telemetry.v1.toFixed(2)} m/s
        </div>

        <div
          ref={v2BadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          v₂ {telemetry.v2.toFixed(2)} m/s
        </div>

        <div
          ref={epBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          Ep {telemetry.epSpring.toFixed(2)} J
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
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
            onClick={handleReset}
            title="重置"
            aria-label="重置"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* Data Sheet */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[364px] sm:w-[348px] max-h-[calc(100dvh-120px)] flex-col gap-3.5 overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                    动量与能量验证
                  </div>
                  <div className="mt-0.5 text-[11.5px] font-medium text-slate-500">
                    {phaseText}
                  </div>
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

              {/* Hero Momentum Conservation Verification */}
              <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11.5px] font-medium text-slate-500">
                    系统总动量守恒验证
                  </span>
                  <span className="text-[11.5px] font-semibold text-emerald-700">
                    p前 = p后
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-3 border-b border-slate-900/[0.07] pb-2.5">
                  <div>
                    <div className="text-[11px] text-slate-500">碰前 p前</div>
                    <div className="mt-0.5 text-[22px] font-semibold tracking-tight text-slate-900 tabular-nums">
                      {telemetry.pInitial.toFixed(2)}
                      <span className="ml-1 text-[11px] font-medium text-slate-500">
                        kg m/s
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">当前 p总</div>
                    <div className="mt-0.5 text-[22px] font-semibold tracking-tight text-slate-900 tabular-nums">
                      {telemetry.pTotal.toFixed(2)}
                      <span className="ml-1 text-[11px] font-medium text-slate-500">
                        kg m/s
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between text-[11.5px] text-slate-600 tabular-nums">
                  <span>p₁ = {telemetry.p1.toFixed(2)} kg m/s</span>
                  <span>p₂ = {telemetry.p2.toFixed(2)} kg m/s</span>
                </div>
              </div>

              {/* Real-Time Velocities */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[18px] bg-white/65 px-3.5 py-2.5 ring-1 ring-white/85">
                  <div className="text-[11px] font-medium text-rose-700">
                    滑块 1 速度 v₁
                  </div>
                  <div className="mt-0.5 text-[19px] font-semibold text-slate-900 tabular-nums">
                    {telemetry.v1.toFixed(2)}
                    <span className="ml-1 text-[11px] font-medium text-slate-500">
                      m/s
                    </span>
                  </div>
                </div>

                <div className="rounded-[18px] bg-white/65 px-3.5 py-2.5 ring-1 ring-white/85">
                  <div className="text-[11px] font-medium text-blue-700">
                    滑块 2 速度 v₂
                  </div>
                  <div className="mt-0.5 text-[19px] font-semibold text-slate-900 tabular-nums">
                    {telemetry.v2.toFixed(2)}
                    <span className="ml-1 text-[11px] font-medium text-slate-500">
                      m/s
                    </span>
                  </div>
                </div>
              </div>

              {/* Energy Bar Comparison */}
              <div className="rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
                <div className="mb-2.5 flex items-baseline justify-between">
                  <span className="text-[11.5px] font-medium text-slate-500">
                    能量分配对比
                  </span>
                  <span className="text-[11.5px] font-medium text-slate-600 tabular-nums">
                    E前 {telemetry.eInitial.toFixed(2)} J
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="mb-1 flex justify-between text-[11.5px] tabular-nums">
                      <span className="font-medium text-rose-700">动能 Ek₁</span>
                      <span className="font-semibold text-slate-800">
                        {telemetry.ek1.toFixed(2)} J
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/[0.07]">
                      <div
                        className="h-full rounded-full bg-rose-600 transition-[width] duration-75"
                        style={{ width: `${ek1Pct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11.5px] tabular-nums">
                      <span className="font-medium text-blue-700">动能 Ek₂</span>
                      <span className="font-semibold text-slate-800">
                        {telemetry.ek2.toFixed(2)} J
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/[0.07]">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-[width] duration-75"
                        style={{ width: `${ek2Pct}%` }}
                      />
                    </div>
                  </div>

                  {config.mode === 'spring' && (
                    <div>
                      <div className="mb-1 flex justify-between text-[11.5px] tabular-nums">
                        <span className="font-medium text-amber-700">
                          弹性势能 Ep
                        </span>
                        <span className="font-semibold text-slate-800">
                          {telemetry.epSpring.toFixed(2)} J
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/[0.07]">
                        <div
                          className="h-full rounded-full bg-amber-500 transition-[width] duration-75"
                          style={{ width: `${epPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {config.mode === 'inelastic' && (
                    <div>
                      <div className="mb-1 flex justify-between text-[11.5px] tabular-nums">
                        <span className="font-medium text-slate-600">
                          机械能损失 E损
                        </span>
                        <span className="font-semibold text-slate-800">
                          {telemetry.eLoss.toFixed(2)} J
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/[0.07]">
                        <div
                          className="h-full rounded-full bg-slate-500 transition-[width] duration-75"
                          style={{ width: `${lossPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {(config.mode === 'spring' || config.mode === 'inelastic') && (
                  <div className="mt-3 flex items-center justify-between border-t border-slate-900/[0.07] pt-2 text-[11.5px] text-slate-600 tabular-nums">
                    <span>共速 v共 = {telemetry.vCommon.toFixed(2)} m/s</span>
                    <span>
                      {config.mode === 'spring'
                        ? `Ep最大 = ${telemetry.epMax.toFixed(2)} J`
                        : `E损 = ${telemetry.epMax.toFixed(2)} J`}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Params Popover */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[364px] sm:w-[348px] max-h-[calc(100dvh-120px)] flex-col gap-3.5 overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
              <div className="flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                  实验参数设置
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

              {/* Collision Mode Selector */}
              <div className="grid grid-cols-3 gap-1 rounded-full bg-slate-900/[0.06] p-1 text-[11.5px] font-medium">
                {MODE_OPTIONS.map((opt) => {
                  const active = config.mode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleModeChange(opt.value)}
                      className={`rounded-full py-1.5 transition cursor-pointer ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Quick Textbook Presets */}
              <div>
                <div className="mb-1.5 text-[11.5px] font-medium text-slate-500">
                  经典预设
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COLLISION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyTextbookPreset(preset.config)}
                      className="rounded-full bg-white/75 px-2.5 py-1 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-slate-900 hover:text-white active:scale-95 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Parameter Sliders */}
              <div className="space-y-3 rounded-[20px] bg-white/70 p-3.5 ring-1 ring-white/85">
                <div>
                  <div className="mb-1 flex justify-between text-[12px] tabular-nums">
                    <span className="font-medium text-rose-700">质量 m₁</span>
                    <span className="font-semibold text-slate-800">
                      {config.m1.toFixed(1)} kg
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.5}
                    max={5.0}
                    step={0.1}
                    value={config.m1}
                    onChange={(e) =>
                      updateParam({ m1: parseFloat(e.target.value) })
                    }
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[12px] tabular-nums">
                    <span className="font-medium text-blue-700">质量 m₂</span>
                    <span className="font-semibold text-slate-800">
                      {config.m2.toFixed(1)} kg
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.5}
                    max={5.0}
                    step={0.1}
                    value={config.m2}
                    onChange={(e) =>
                      updateParam({ m2: parseFloat(e.target.value) })
                    }
                  />
                </div>

                <div className="border-t border-slate-900/[0.07] pt-2.5">
                  <div className="mb-1 flex justify-between text-[12px] tabular-nums">
                    <span className="font-medium text-rose-700">初速度 v₁</span>
                    <span className="font-semibold text-slate-800">
                      {config.v1.toFixed(1)} m/s
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={-4.0}
                    max={6.0}
                    step={0.1}
                    value={config.v1}
                    onChange={(e) =>
                      updateParam({ v1: parseFloat(e.target.value) })
                    }
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[12px] tabular-nums">
                    <span className="font-medium text-blue-700">初速度 v₂</span>
                    <span className="font-semibold text-slate-800">
                      {config.v2.toFixed(1)} m/s
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={-4.0}
                    max={4.0}
                    step={0.1}
                    value={config.v2}
                    onChange={(e) =>
                      updateParam({ v2: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {config.mode === 'spring' && (
                  <div className="border-t border-slate-900/[0.07] pt-2.5">
                    <div className="mb-1 flex justify-between text-[12px] tabular-nums">
                      <span className="font-medium text-amber-700">
                        劲度系数 k
                      </span>
                      <span className="font-semibold text-slate-800">
                        {config.k.toFixed(0)} N/m
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={20}
                      max={120}
                      step={5}
                      value={config.k}
                      onChange={(e) =>
                        updateParam({ k: parseFloat(e.target.value) })
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="collision-lab"
              moduleTitle="碰撞实验台"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Timeline Dock */}
      <BottomStageBar
        presets={COLLISION_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerDock}
      />
    </div>
  );
};
