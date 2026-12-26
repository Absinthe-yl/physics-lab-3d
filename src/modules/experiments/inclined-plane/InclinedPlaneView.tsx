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
import { SegmentedControl } from '../../../core/ui/SegmentedControl';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import { getRegimeLabel, solveInclineAtTime } from './physics';
import { InclinedPlaneLabels, InclinedPlaneScene } from './InclinedPlaneScene';
import {
  GRAVITY,
  INCLINED_PLANE_CAMERA_PRESETS,
  InclinedPlaneCameraPresetId,
  InclinedPlaneConfig,
  InclineInstantState,
  InclineMode,
  INITIAL_INCLINED_PLANE_CONFIG,
  SIMULATION_DURATION_S,
} from './types';

const INITIAL_STATE = solveInclineAtTime(INITIAL_INCLINED_PLANE_CONFIG, 0);

interface InclinedPlaneViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const InclinedPlaneView: React.FC<InclinedPlaneViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<InclinedPlaneScene | null>(null);

  // 60fps imperative 3D-tracked floating mini-pill refs
  const angleBadgeRef = useRef<HTMLDivElement | null>(null);
  const mgBadgeRef = useRef<HTMLDivElement | null>(null);
  const gxBadgeRef = useRef<HTMLDivElement | null>(null);
  const gyBadgeRef = useRef<HTMLDivElement | null>(null);
  const normalBadgeRef = useRef<HTMLDivElement | null>(null);
  const frictionBadgeRef = useRef<HTMLDivElement | null>(null);
  const wedgeAccelBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<InclinedPlaneConfig>(
    INITIAL_INCLINED_PLANE_CONFIG
  );
  const [simState, setSimState] = useState<InclineInstantState>(INITIAL_STATE);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.5);
  const [activePreset, setActivePreset] =
    useState<InclinedPlaneCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'data' | 'params' | 'notes'
  >('none');

  const handleTogglePlay = useCallback(() => {
    setPlaying((prev) => {
      const next = !prev;
      if (next && simState.t >= SIMULATION_DURATION_S - 0.01) {
        sceneRef.current?.seek(0);
      }
      return next;
    });
  }, [simState.t]);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new InclinedPlaneScene(
      container,
      INITIAL_INCLINED_PLANE_CONFIG,
      {
        onStateChange: (nextState) => {
          setSimState(nextState);
          if (nextState.t >= SIMULATION_DURATION_S - 1e-4) {
            setPlaying(false);
          }
        },
        onLabels: (labels: InclinedPlaneLabels) => {
          applyProjectedStyle(angleBadgeRef.current, labels.angleBadge);
          applyProjectedStyle(mgBadgeRef.current, labels.mgBadge);
          applyProjectedStyle(gxBadgeRef.current, labels.gxBadge);
          applyProjectedStyle(gyBadgeRef.current, labels.gyBadge);
          applyProjectedStyle(normalBadgeRef.current, labels.normalBadge);
          applyProjectedStyle(frictionBadgeRef.current, labels.frictionBadge);
          applyProjectedStyle(
            wedgeAccelBadgeRef.current,
            labels.wedgeAccelBadge
          );
        },
        onDragTheta: (thetaDeg) => {
          setPlaying(false);
          sceneRef.current?.setPlaying(false);
          setConfig((prev) => ({ ...prev, thetaDeg }));
        },
        onDragStartPos: (startPosM) => {
          setPlaying(false);
          sceneRef.current?.setPlaying(false);
          setConfig((prev) => ({ ...prev, startPosM }));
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
    (patch: Partial<InclinedPlaneConfig>) => {
      const onlyShowForces =
        Object.keys(patch).length === 1 && patch.showForces !== undefined;
      if (!onlyShowForces) {
        setPlaying(false);
        sceneRef.current?.setPlaying(false);
        sceneRef.current?.seek(0);
      }
      setConfig((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleModeChange = useCallback((mode: InclineMode) => {
    setPlaying(false);
    sceneRef.current?.setPlaying(false);
    sceneRef.current?.seek(0);
    setConfig((prev) => ({
      ...prev,
      mode,
      mu: mode === 'accelerating' ? 0 : prev.mu === 0 ? 0.35 : prev.mu,
      aWedge: mode === 'accelerating' ? 8.0 : prev.aWedge,
    }));
  }, []);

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
    const id = presetId as InclinedPlaneCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    sceneRef.current?.setPlaying(false);
    setConfig(INITIAL_INCLINED_PLANE_CONFIG);
    sceneRef.current?.seek(0);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const applyQuickScenario = useCallback(
    (patch: Partial<InclinedPlaneConfig>, autoPlay: boolean) => {
      setConfig((prev) => ({ ...prev, ...patch }));
      sceneRef.current?.seek(0);
      setPlaying(autoPlay);
      sceneRef.current?.setPlaying(autoPlay);
    },
    []
  );

  const isStaticFriction =
    simState.regime === 'static' || simState.regime === 'critical-rest';

  const regimeColorClass =
    simState.regime === 'detached' || simState.regime === 'critical-detach'
      ? 'text-rose-600'
      : simState.regime === 'critical-rest'
        ? 'text-amber-600'
        : simState.regime === 'static'
          ? 'text-emerald-700'
          : 'text-blue-700';

  const timelineSlot = (
    <TimelineBar
      time={simState.t}
      duration={SIMULATION_DURATION_S}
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

      {/* 3D-Tracked Liquid Glass Mini-Pills */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={angleBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          θ {config.thetaDeg.toFixed(1)}°
        </div>

        <div
          ref={mgBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-800/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg {simState.weightN.toFixed(1)} N
        </div>

        <div
          ref={gxBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg sinθ {simState.gxN.toFixed(1)} N
        </div>

        <div
          ref={gyBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg cosθ {simState.gyN.toFixed(1)} N
        </div>

        <div
          ref={normalBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          N {simState.normalN.toFixed(1)} N
        </div>

        <div
          ref={frictionBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/92 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {isStaticFriction ? 'f静' : 'f滑'} {simState.frictionMagN.toFixed(1)} N
        </div>

        <div
          ref={wedgeAccelBadgeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-cyan-700/92 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          a斜 {Math.abs(config.aWedge).toFixed(1)} m/s²{' '}
          {config.aWedge >= 0 ? '→' : '←'}
        </div>
      </div>

      {/* Top-Right Liquid-Glass Controls */}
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
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[364px] sm:w-[356px] max-h-[calc(100dvh-118px)] flex-col overflow-y-auto rounded-[26px] p-5 text-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[15px] font-semibold tracking-tight text-slate-900">
                  受力与临界数据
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

              {/* Primary Hero Metric */}
              <div className="mb-3.5 rounded-[20px] bg-white/70 p-4 ring-1 ring-white/85">
                <div className="flex items-baseline justify-between">
                  <span className={`text-[13px] font-semibold ${regimeColorClass}`}>
                    {getRegimeLabel(simState.regime)}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    {config.mode === 'fixed' ? '固定斜面临界' : '水平加速斜面'}
                  </span>
                </div>

                {config.mode === 'fixed' ? (
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-[30px] font-bold tracking-tight text-slate-900 tabular-nums">
                      {Math.abs(simState.accelAlong).toFixed(2)}
                    </span>
                    <span className="text-[13px] font-medium text-slate-500">
                      m/s² 沿斜面向下加速度 a
                    </span>
                  </div>
                ) : (
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span
                      className={`text-[30px] font-bold tracking-tight tabular-nums ${
                        simState.isDetached ? 'text-rose-600' : 'text-blue-700'
                      }`}
                    >
                      {simState.normalN.toFixed(2)}
                    </span>
                    <span className="text-[13px] font-medium text-slate-500">
                      N 斜面支持力 N
                    </span>
                  </div>
                )}

                <div className="mt-2 border-t border-slate-900/[0.07] pt-2 text-[11.5px] font-medium text-slate-600 tabular-nums">
                  {config.mode === 'fixed'
                    ? 'a = g(sinθ - μ cosθ)'
                    : 'N = m(g cosθ - a斜 sinθ)'}
                </div>
              </div>

              {/* Critical Threshold Comparison */}
              {config.mode === 'fixed' ? (
                <div className="mb-3.5 space-y-2 rounded-[18px] bg-white/58 p-3.5 ring-1 ring-white/80 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">当前倾角 θ</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.thetaDeg.toFixed(1)}° (tanθ = {simState.tanTheta.toFixed(3)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">临界角 θ临 = arctan(μ)</span>
                    <span className="font-semibold text-rose-600 tabular-nums">
                      {simState.thetaCritDeg.toFixed(1)}° (μ = {config.mu.toFixed(2)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-900/[0.06] pt-2">
                    <span className="text-slate-500">临界判据</span>
                    <span className={`font-semibold ${regimeColorClass}`}>
                      {simState.regime === 'static'
                        ? 'tanθ < μ 静摩擦平衡'
                        : simState.regime === 'critical-rest'
                          ? 'tanθ = μ 临界滑动'
                          : 'tanθ > μ 加速下滑'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="mb-3.5 space-y-2 rounded-[18px] bg-white/58 p-3.5 ring-1 ring-white/80 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">斜面加速度 a斜</span>
                    <span className="font-semibold text-cyan-700 tabular-nums">
                      {config.aWedge >= 0 ? '+' : ''}
                      {config.aWedge.toFixed(2)} m/s² ({config.aWedge >= 0 ? '向右' : '向左'})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">脱离临界 a临 = g cotθ</span>
                    <span className="font-semibold text-rose-600 tabular-nums">
                      +{simState.aDetachCrit.toFixed(2)} m/s²
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">光滑相对静止 a静 = -g tanθ</span>
                    <span className="font-semibold text-amber-700 tabular-nums">
                      -{simState.aRestCrit.toFixed(2)} m/s²
                    </span>
                  </div>
                </div>
              )}

              {/* Force Decomposition Table */}
              <div className="mb-3.5 grid grid-cols-2 gap-2 text-[12px]">
                <div className="rounded-[16px] bg-white/60 px-3 py-2.5 ring-1 ring-white/80">
                  <div className="text-[11px] text-slate-500">重力沿斜面 Gx</div>
                  <div className="mt-0.5 text-[15px] font-semibold text-amber-700 tabular-nums">
                    {simState.gxN.toFixed(2)} N
                  </div>
                </div>
                <div className="rounded-[16px] bg-white/60 px-3 py-2.5 ring-1 ring-white/80">
                  <div className="text-[11px] text-slate-500">重力垂直斜面 Gy</div>
                  <div className="mt-0.5 text-[15px] font-semibold text-slate-700 tabular-nums">
                    {simState.gyN.toFixed(2)} N
                  </div>
                </div>
                <div className="rounded-[16px] bg-white/60 px-3 py-2.5 ring-1 ring-white/80">
                  <div className="text-[11px] text-slate-500">支持力 N</div>
                  <div className="mt-0.5 text-[15px] font-semibold text-blue-700 tabular-nums">
                    {simState.normalN.toFixed(2)} N
                  </div>
                </div>
                <div className="rounded-[16px] bg-white/60 px-3 py-2.5 ring-1 ring-white/80">
                  <div className="text-[11px] text-slate-500">
                    {isStaticFriction ? '静摩擦力 f静' : '滑动摩擦力 f滑'}
                  </div>
                  <div className="mt-0.5 text-[15px] font-semibold text-rose-600 tabular-nums">
                    {simState.frictionMagN.toFixed(2)} N
                  </div>
                </div>
              </div>

              {/* Quick Critical Regime Presets */}
              <div className="grid grid-cols-3 gap-1.5">
                {config.mode === 'fixed' ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickScenario({ thetaDeg: 15, mu: 0.45 }, false)
                      }
                      className="rounded-xl bg-white/75 py-1.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-900/[0.07] transition hover:bg-white cursor-pointer"
                    >
                      静摩擦平衡
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const critDeg =
                          Math.round(
                            ((Math.atan(config.mu) * 180) / Math.PI) * 2
                          ) / 2;
                        applyQuickScenario(
                          { thetaDeg: Math.max(5, Math.min(60, critDeg)) },
                          false
                        );
                      }}
                      className="rounded-xl bg-white/75 py-1.5 text-[11px] font-medium text-amber-700 ring-1 ring-slate-900/[0.07] transition hover:bg-white cursor-pointer"
                    >
                      θ = θ临 临界
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickScenario({ thetaDeg: 38, mu: 0.25 }, true)
                      }
                      className="rounded-xl bg-slate-900 py-1.5 text-[11px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
                    >
                      加速下滑
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const aRest =
                          -Math.round(
                            GRAVITY *
                              Math.tan((config.thetaDeg * Math.PI) / 180) *
                              10
                          ) / 10;
                        applyQuickScenario(
                          { mu: 0, aWedge: Math.max(-15, aRest) },
                          true
                        );
                      }}
                      className="rounded-xl bg-white/75 py-1.5 text-[11px] font-medium text-amber-700 ring-1 ring-slate-900/[0.07] transition hover:bg-white cursor-pointer"
                    >
                      相对静止
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const thetaForDetach = Math.max(32, config.thetaDeg);
                        const aCrit =
                          Math.round(
                            (GRAVITY /
                              Math.tan((thetaForDetach * Math.PI) / 180)) *
                              10
                          ) / 10;
                        applyQuickScenario(
                          {
                            thetaDeg: thetaForDetach,
                            mu: 0,
                            aWedge: Math.min(20, aCrit),
                          },
                          true
                        );
                      }}
                      className="rounded-xl bg-white/75 py-1.5 text-[11px] font-medium text-rose-600 ring-1 ring-slate-900/[0.07] transition hover:bg-white cursor-pointer"
                    >
                      临界脱离
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickScenario(
                          { thetaDeg: 37, mu: 0, aWedge: 16.5 },
                          true
                        )
                      }
                      className="rounded-xl bg-slate-900 py-1.5 text-[11px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
                    >
                      脱离失重
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Parameters Sheet */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[350px] sm:w-[336px] max-h-[calc(100dvh-118px)] flex-col overflow-y-auto rounded-[26px] p-5 text-slate-900">
              <div className="mb-3.5 flex items-center justify-between">
                <span className="text-[15px] font-semibold tracking-tight text-slate-900">
                  实验参数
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

              {/* Mode Selector */}
              <div className="mb-4">
                <div className="mb-1.5 text-[11.5px] font-medium text-slate-500">
                  实验情景
                </div>
                <SegmentedControl<InclineMode>
                  options={[
                    { value: 'fixed', label: '固定斜面临界' },
                    { value: 'accelerating', label: '水平加速脱离' },
                  ]}
                  value={config.mode}
                  onChange={handleModeChange}
                />
              </div>

              <div className="space-y-4">
                {/* Theta */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-600">斜面倾角 θ</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.thetaDeg.toFixed(1)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={5}
                    max={60}
                    step={0.5}
                    value={config.thetaDeg}
                    onChange={(e) =>
                      handleConfigChange({ thetaDeg: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Mu */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-600">动摩擦因数 μ</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.mu.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0}
                    max={1}
                    step={0.01}
                    value={config.mu}
                    onChange={(e) =>
                      handleConfigChange({ mu: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Mass */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-slate-600">滑块质量 m</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.massKg.toFixed(1)} kg
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.5}
                    max={5.0}
                    step={0.1}
                    value={config.massKg}
                    onChange={(e) =>
                      handleConfigChange({ massKg: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Wedge horizontal acceleration (accelerating mode) */}
                {config.mode === 'accelerating' && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-slate-600">
                        斜面水平加速度 a斜
                      </span>
                      <span className="font-semibold text-cyan-700 tabular-nums">
                        {config.aWedge >= 0 ? '+' : ''}
                        {config.aWedge.toFixed(1)} m/s²
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={-15}
                      max={20}
                      step={0.2}
                      value={config.aWedge}
                      onChange={(e) =>
                        handleConfigChange({ aWedge: parseFloat(e.target.value) })
                      }
                    />
                    <div className="mt-1 flex justify-between text-[10.5px] text-slate-400">
                      <span>← 向左推 (-15)</span>
                      <span>0</span>
                      <span>向右拉 (+20) →</span>
                    </div>
                  </div>
                )}

                {/* Force vector visibility toggle */}
                <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-3">
                  <span className="text-[12.5px] font-medium text-slate-700">
                    显示受力分解矢量
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleConfigChange({ showForces: !config.showForces })
                    }
                    className={`relative h-6 w-11 rounded-full transition-colors cursor-pointer ${
                      config.showForces ? 'bg-slate-900' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                        config.showForces ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Notes Sheet */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="inclined-plane"
              moduleTitle="斜面受力与临界模型"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Timeline Playback Bar */}
      <BottomStageBar
        presets={INCLINED_PLANE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={timelineSlot}
      />
    </div>
  );
};
