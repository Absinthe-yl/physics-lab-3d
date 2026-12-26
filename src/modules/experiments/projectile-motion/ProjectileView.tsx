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
import { buildTelemetry, getModeDuration } from './physics';
import { ProjectileScene } from './ProjectileScene';
import {
  INITIAL_PROJECTILE_CONFIG,
  PROJECTILE_CAMERA_PRESETS,
  ProjectileCameraPresetId,
  ProjectileConfig,
  ProjectileLabels,
  ProjectileMode,
  ProjectileTelemetry,
} from './types';

const INITIAL_TELEMETRY: ProjectileTelemetry = buildTelemetry(
  INITIAL_PROJECTILE_CONFIG,
  getModeDuration(INITIAL_PROJECTILE_CONFIG) * 0.54,
  false
);

interface ProjectileViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const ProjectileView: React.FC<ProjectileViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ProjectileScene | null>(null);

  // 60fps imperative DOM pill refs (Tailwind opacity-0, no inline opacity conflict)
  const hLauncherRef = useRef<HTMLDivElement | null>(null);
  const v0TipRef = useRef<HTMLDivElement | null>(null);
  const ballVRef = useRef<HTMLDivElement | null>(null);
  const xMidRef = useRef<HTMLDivElement | null>(null);
  const landingXRef = useRef<HTMLDivElement | null>(null);
  const vUpTipRef = useRef<HTMLDivElement | null>(null);
  const vUpBallRef = useRef<HTMLDivElement | null>(null);
  const vUpApexRef = useRef<HTMLDivElement | null>(null);
  const vUpSymRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<ProjectileConfig>(INITIAL_PROJECTILE_CONFIG);
  const [telemetry, setTelemetry] = useState<ProjectileTelemetry>(INITIAL_TELEMETRY);
  const [speed, setSpeed] = useState<number>(0.5);
  const [activePreset, setActivePreset] = useState<ProjectileCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  const patchConfig = useCallback((patch: Partial<ProjectileConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const instance = new ProjectileScene(container, INITIAL_PROJECTILE_CONFIG, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onLabels: (labels: ProjectileLabels) => {
        applyProjectedStyle(hLauncherRef.current, labels.hLauncher);
        applyProjectedStyle(v0TipRef.current, labels.v0Tip);
        applyProjectedStyle(ballVRef.current, labels.ballV);
        applyProjectedStyle(xMidRef.current, labels.xMid);
        applyProjectedStyle(landingXRef.current, labels.landingX);
        applyProjectedStyle(vUpTipRef.current, labels.vUpTip);
        applyProjectedStyle(vUpBallRef.current, labels.vUpBall);
        applyProjectedStyle(vUpApexRef.current, labels.vUpApex);
        applyProjectedStyle(vUpSymRef.current, labels.vUpSym);
      },
      onConfigDrag: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
    });

    sceneRef.current = instance;
    return () => {
      instance.dispose();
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
    const id = presetId as ProjectileCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    sceneRef.current?.setPlaybackSpeed(nextSpeed);
  }, []);

  const handleReset = useCallback(() => {
    setConfig((prev) => ({
      ...INITIAL_PROJECTILE_CONFIG,
      mode: prev.mode,
    }));
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const hSnap = telemetry.horizontal;
  const vSnap = telemetry.vertical;

  const phaseText =
    vSnap.phase === 'rising'
      ? '上升阶段'
      : vSnap.phase === 'apex'
        ? '最高点'
        : vSnap.phase === 'falling'
          ? '下落阶段'
          : '落回原点';

  const centerTimeline = (
    <TimelineBar
      time={telemetry.timeS}
      duration={telemetry.durationS}
      playing={telemetry.playing}
      speed={speed}
      speeds={[0.1, 0.25, 0.5, 1]}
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
        {/* Horizontal Mode Labels */}
        <div
          ref={hLauncherRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          H {config.heightM.toFixed(2)} m
        </div>

        <div
          ref={v0TipRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v₀ {config.v0Horizontal.toFixed(1)} m/s
        </div>

        <div
          ref={ballVRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v {hSnap.speed.toFixed(2)} m/s
        </div>

        <div
          ref={xMidRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-500/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          x/2 {hSnap.xMidM.toFixed(2)} m
        </div>

        <div
          ref={landingXRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          X {hSnap.rangeM.toFixed(2)} m
        </div>

        {/* Vertical-Up Mode Labels */}
        <div
          ref={vUpTipRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          v₀ {config.v0Vertical.toFixed(1)} m/s
        </div>

        <div
          ref={vUpBallRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          vy {vSnap.vy >= 0 ? '+' : ''}
          {vSnap.vy.toFixed(2)} m/s
        </div>

        <div
          ref={vUpApexRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 tabular-nums opacity-0"
        >
          Hmax {vSnap.hMaxM.toFixed(2)} m
        </div>

        <div
          ref={vUpSymRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-sky-800 tabular-nums opacity-0"
        >
          对称 |v| {vSnap.speed.toFixed(2)} m/s
        </div>
      </div>

      {/* Top-Right Floating Liquid Glass Capsules (top-left clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Mode Segmented Glass Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'horizontal' as ProjectileMode, label: '平抛运动' },
                { id: 'vertical-up' as ProjectileMode, label: '竖直上抛' },
              ]
            ).map((m) => (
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
              setActivePopover((p) => (p === 'data' ? 'none' : 'data'))
            }
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'data'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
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
            <SlidersHorizontal className="h-3.5 w-3.5" />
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
            <NotebookPen className="h-3.5 w-3.5" />
            笔记
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="重置默认参数"
            aria-label="重置默认参数"
            className="liquid-glass flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Popover Sheet: Data */}
        {activePopover === 'data' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[356px] sm:w-[348px] max-h-[calc(100dvh-115px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                {config.mode === 'horizontal' ? '平抛运动实时数据' : '竖直上抛实时数据'}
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

            {config.mode === 'horizontal' ? (
              <div className="space-y-3">
                {/* Primary Hero Metrics */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">瞬时速度 v</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-rose-600 tabular-nums">
                      {hSnap.speed.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">m/s</div>
                  </div>
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">水平位移 x</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-blue-600 tabular-nums">
                      {hSnap.xM.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">m</div>
                  </div>
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">离地高度 y</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-emerald-600 tabular-nums">
                      {hSnap.yM.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">m</div>
                  </div>
                </div>

                {/* Core Theorem: tanα / tanβ = 2 */}
                <div className="rounded-2xl bg-white/75 p-3.5 ring-1 ring-white/90">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[12px] font-semibold text-slate-700">
                      偏角推论 tanα / tanβ
                    </span>
                    <span className="text-[22px] font-bold tracking-tight text-slate-900 tabular-nums">
                      {hSnap.tanRatio.toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-slate-900/[0.06] pt-2 text-[11.5px] text-slate-600 tabular-nums">
                    <div>速度偏角 α {hSnap.alphaDeg.toFixed(1)}°</div>
                    <div>位移偏角 β {hSnap.betaDeg.toFixed(1)}°</div>
                    <div>tanα {hSnap.tanAlpha.toFixed(3)}</div>
                    <div>tanβ {hSnap.tanBeta.toFixed(3)}</div>
                  </div>
                </div>

                {/* Backward Velocity Extension Midpoint */}
                <div className="rounded-2xl bg-amber-50/75 p-3.5 ring-1 ring-amber-200/70">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[12px] font-semibold text-amber-900">
                      反向延长线交点 x/2
                    </span>
                    <span className="text-[19px] font-bold text-amber-700 tabular-nums">
                      {hSnap.xMidM.toFixed(2)} m
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-amber-900/75 tabular-nums">
                    <span>当前水平位移 x = {hSnap.xM.toFixed(2)} m</span>
                    <span>恒为水平中点</span>
                  </div>
                </div>

                {/* Velocity Components & Flight Summary */}
                <div className="rounded-2xl bg-white/70 p-3 ring-1 ring-white/85 text-[12px] text-slate-600 tabular-nums space-y-1.5">
                  <div className="flex justify-between">
                    <span>分速度 vx / vy</span>
                    <span className="font-semibold text-slate-800">
                      {hSnap.vx.toFixed(2)} m/s  {hSnap.vy.toFixed(2)} m/s
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>下落高度 Δy = ½gt²</span>
                    <span className="font-semibold text-slate-800">
                      {hSnap.dropM.toFixed(2)} m
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-900/[0.06] pt-1.5">
                    <span>落地时间 t = √(2H/g)</span>
                    <span className="font-semibold text-slate-800">
                      {hSnap.tLand.toFixed(2)} s
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>水平射程 X = v₀t</span>
                    <span className="font-semibold text-slate-800">
                      {hSnap.rangeM.toFixed(2)} m
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Vertical-Up Hero Metrics */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">最大高度 Hmax</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-emerald-600 tabular-nums">
                      {vSnap.hMaxM.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">m</div>
                  </div>
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">上升时间 t上</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-blue-600 tabular-nums">
                      {vSnap.tUp.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">s</div>
                  </div>
                  <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                    <div className="text-[11px] font-medium text-slate-500">瞬时速度 vy</div>
                    <div className="mt-1 text-[20px] font-bold tracking-tight text-rose-600 tabular-nums">
                      {vSnap.vy >= 0 ? '+' : ''}
                      {vSnap.vy.toFixed(1)}
                    </div>
                    <div className="text-[10.5px] text-slate-400">m/s</div>
                  </div>
                </div>

                {/* Symmetry Verification Card */}
                <div className="rounded-2xl bg-sky-50/75 p-3.5 ring-1 ring-sky-200/70">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[12px] font-semibold text-sky-900">
                      等高对称速率 |v上| = |v下|
                    </span>
                    <span className="text-[19px] font-bold text-sky-700 tabular-nums">
                      {vSnap.speed.toFixed(2)} m/s
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-sky-900/10 pt-2 text-[11.5px] text-sky-900/80 tabular-nums">
                    <div>当前时刻 {vSnap.t.toFixed(2)} s</div>
                    <div>对称时刻 {vSnap.symmetricTimeS.toFixed(2)} s</div>
                    <div>距最高点 Δt {vSnap.transitDeltaTS.toFixed(2)} s</div>
                    <div>状态 {phaseText}</div>
                  </div>
                </div>

                {/* Kinematics Breakdown */}
                <div className="rounded-2xl bg-white/70 p-3 ring-1 ring-white/85 text-[12px] text-slate-600 tabular-nums space-y-1.5">
                  <div className="flex justify-between">
                    <span>当前高度 y = v₀t − ½gt²</span>
                    <span className="font-semibold text-slate-800">
                      {vSnap.yM.toFixed(2)} m
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>往返总时间 T = 2v₀/g</span>
                    <span className="font-semibold text-slate-800">
                      {vSnap.tTotal.toFixed(2)} s
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>上升下落时间比 t上 / t下</span>
                    <span className="font-semibold text-slate-800">1 : 1</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Popover Sheet: Params */}
        {activePopover === 'params' && (
          <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[344px] sm:w-[336px] max-h-[calc(100dvh-115px)] flex-col overflow-y-auto rounded-[26px] p-4 sm:p-5 text-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[15px] font-semibold tracking-tight text-slate-900">
                实验参数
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

            <div className="space-y-4">
              {config.mode === 'horizontal' ? (
                <>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-slate-700">抛出高度 H</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {config.heightM.toFixed(2)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={1.0}
                      max={5.0}
                      step={0.05}
                      value={config.heightM}
                      onChange={(e) =>
                        patchConfig({ heightM: parseFloat(e.target.value) })
                      }
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-slate-700">水平初速度 v₀</span>
                      <span className="font-semibold text-blue-700 tabular-nums">
                        {config.v0Horizontal.toFixed(1)} m/s
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={1.0}
                      max={8.0}
                      step={0.1}
                      value={config.v0Horizontal}
                      onChange={(e) =>
                        patchConfig({ v0Horizontal: parseFloat(e.target.value) })
                      }
                    />
                  </div>
                </>
              ) : (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-slate-700">竖直初速度 v₀</span>
                    <span className="font-semibold text-blue-700 tabular-nums">
                      {config.v0Vertical.toFixed(1)} m/s
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={2.0}
                    max={12.0}
                    step={0.1}
                    value={config.v0Vertical}
                    onChange={(e) =>
                      patchConfig({ v0Vertical: parseFloat(e.target.value) })
                    }
                  />
                </div>
              )}

              {/* Visual Layer Toggles */}
              <div className="space-y-2 border-t border-slate-900/[0.07] pt-3">
                <div className="text-[11.5px] font-semibold text-slate-500">
                  辅助显示
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      patchConfig({ showStrobe: !config.showStrobe })
                    }
                    className={`rounded-xl px-3 py-2 text-[12px] font-medium transition cursor-pointer ${
                      config.showStrobe
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-900/[0.05] text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    频闪留影
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      patchConfig({ showVectors: !config.showVectors })
                    }
                    className={`rounded-xl px-3 py-2 text-[12px] font-medium transition cursor-pointer ${
                      config.showVectors
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-900/[0.05] text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    速度矢量
                  </button>

                  {config.mode === 'horizontal' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          patchConfig({
                            showBackwardExt: !config.showBackwardExt,
                          })
                        }
                        className={`rounded-xl px-3 py-2 text-[12px] font-medium transition cursor-pointer ${
                          config.showBackwardExt
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-900/[0.05] text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        反向延长线 x/2
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          patchConfig({
                            showProjections: !config.showProjections,
                          })
                        }
                        className={`rounded-xl px-3 py-2 text-[12px] font-medium transition cursor-pointer ${
                          config.showProjections
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-900/[0.05] text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        分运动同步球
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Popover Sheet: Notes */}
        {activePopover === 'notes' && (
          <NotesSheet
            moduleId="projectile-motion"
            moduleTitle="平抛与竖直上抛运动"
            onClose={() => setActivePopover('none')}
          />
        )}
      </div>

      {/* Bottom Floating Camera Presets + Precision Timeline Bar */}
      <BottomStageBar
        presets={PROJECTILE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerTimeline}
      />
    </div>
  );
};
