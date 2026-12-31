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
import { SegmentedControl } from '../../../core/ui/SegmentedControl';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import {
  buildEquivalentFieldTelemetry,
  computeEquivalentFieldMetrics,
  sampleEquivalentFieldAtTime,
  simulateEquivalentField,
} from './physics';
import {
  CHARGE_MAX_UC,
  CHARGE_MIN_UC,
  EQUIVALENT_FIELD_CAMERA_PRESETS,
  EquivalentFieldCameraPresetId,
  EquivalentFieldConfig,
  EquivalentFieldMode,
  EquivalentFieldTelemetry,
  FIELD_MAX_KVM,
  FIELD_MIN_KVM,
  INITIAL_EQUIVALENT_FIELD_CONFIG,
  LENGTH_MAX_M,
  LENGTH_MIN_M,
  MASS_MAX_KG,
  MASS_MIN_KG,
  MODE_LABELS,
  SPEED_MAX_MS,
  SPEED_MIN_MS,
} from './types';
import {
  EquivalentFieldLabels,
  EquivalentGravityFieldScene,
} from './EquivalentGravityFieldScene';

const INITIAL_SIM = simulateEquivalentField(INITIAL_EQUIVALENT_FIELD_CONFIG);
const INITIAL_TELEMETRY = buildEquivalentFieldTelemetry(
  INITIAL_SIM,
  sampleEquivalentFieldAtTime(INITIAL_SIM, 0)
);

interface EquivalentGravityFieldExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const MODE_OPTIONS: { value: EquivalentFieldMode; label: string }[] = [
  { value: 'pendulum', label: MODE_LABELS.pendulum },
  { value: 'circle', label: MODE_LABELS.circle },
];

export const EquivalentGravityFieldExperiment: React.FC<
  EquivalentGravityFieldExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<EquivalentGravityFieldScene | null>(null);

  // 60fps imperative DOM label refs (zero React re-renders during motion)
  const eqLowestRef = useRef<HTMLDivElement | null>(null);
  const eqHighestRef = useRef<HTMLDivElement | null>(null);
  const fieldERef = useRef<HTMLDivElement | null>(null);
  const vecMgRef = useRef<HTMLDivElement | null>(null);
  const vecQERef = useRef<HTMLDivElement | null>(null);
  const vecTensionRef = useRef<HTMLDivElement | null>(null);
  const vecMgEffRef = useRef<HTMLDivElement | null>(null);
  const detachRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<EquivalentFieldConfig>(
    INITIAL_EQUIVALENT_FIELD_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<EquivalentFieldTelemetry>(INITIAL_TELEMETRY);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [activePreset, setActivePreset] =
    useState<EquivalentFieldCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'data' | 'params'
  >('none');

  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new EquivalentGravityFieldScene(
      container,
      INITIAL_EQUIVALENT_FIELD_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: EquivalentFieldLabels) => {
          applyProjectedStyle(eqLowestRef.current, labels.eqLowest);
          applyProjectedStyle(eqHighestRef.current, labels.eqHighest);
          applyProjectedStyle(fieldERef.current, labels.fieldE);
          applyProjectedStyle(vecMgRef.current, labels.vecMg);
          applyProjectedStyle(vecQERef.current, labels.vecQE);
          applyProjectedStyle(vecTensionRef.current, labels.vecTension);
          applyProjectedStyle(vecMgEffRef.current, labels.vecMgEff);
          applyProjectedStyle(detachRef.current, labels.detachPoint);
        },
        onDragAngle: (angleDeg) => {
          setPlaying(false);
          setConfig((prev) =>
            prev.releaseAngleDeg === angleDeg
              ? prev
              : { ...prev, releaseAngleDeg: angleDeg }
          );
        },
        onDragRelease: (angleDeg) => {
          setConfig((prev) => ({
            ...prev,
            releaseAngleDeg: angleDeg,
            v0: 0,
          }));
          sceneRef.current?.seekTime(0);
          setPlaying(true);
          sceneRef.current?.setPlayback(true, speedRef.current);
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
    const id = presetId as EquivalentFieldCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleModeSwitch = useCallback((nextMode: EquivalentFieldMode) => {
    setConfig((prev) => {
      const metrics = computeEquivalentFieldMetrics(
        prev.massKg,
        prev.chargeUC,
        prev.fieldKVm,
        prev.lengthM
      );
      if (nextMode === 'circle') {
        const vCrit = Math.ceil((metrics.vBottomCritical + 0.05) * 10) / 10;
        return {
          ...prev,
          mode: 'circle',
          releaseAngleDeg: Math.round(metrics.eqAngleDeg),
          v0: Math.min(SPEED_MAX_MS, vCrit),
        };
      }
      return {
        ...prev,
        mode: 'pendulum',
        releaseAngleDeg: Math.round(metrics.eqAngleDeg + 28),
        v0: 0,
      };
    });
    sceneRef.current?.seekTime(0);
    setPlaying(false);
    sceneRef.current?.setPlayback(false, speedRef.current);
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    setSpeed(1);
    setConfig(INITIAL_EQUIVALENT_FIELD_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setPlayback(false, 1);
    sceneRef.current?.seekTime(0);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const applyDemoPreset = useCallback(
    (patch: Partial<EquivalentFieldConfig>, autoPlay = true) => {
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

  const currentMetrics = computeEquivalentFieldMetrics(
    config.massKg,
    config.chargeUC,
    config.fieldKVm,
    config.lengthM
  );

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
        {MODE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => handleModeSwitch(opt.value)}
            className={`rounded-full px-3 py-1 text-[12px] font-medium transition-all duration-200 cursor-pointer ${
              config.mode === opt.value
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Imperative 2D Labels */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={eqLowestRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          等效最低点 {telemetry.eqAngleDeg.toFixed(0)}°
        </div>

        <div
          ref={eqHighestRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          等效最高点 vmin {telemetry.vTopCritical.toFixed(2)} m/s
        </div>

        <div
          ref={fieldERef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums opacity-0"
        >
          匀强电场 E {Math.abs(config.fieldKVm).toFixed(1)} kV/m{' '}
          {config.fieldKVm >= 0 ? '→' : '←'}
        </div>

        <div
          ref={vecMgRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          mg {telemetry.mgN.toFixed(2)} N
        </div>

        <div
          ref={vecQERef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          qE {Math.abs(telemetry.qEN).toFixed(2)} N
        </div>

        <div
          ref={vecTensionRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          T {telemetry.tensionN.toFixed(2)} N
        </div>

        <div
          ref={vecMgEffRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-violet-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg等 {telemetry.mgEffN.toFixed(2)} N
        </div>

        <div
          ref={detachRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-orange-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          松绳脱轨 T 0 N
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
              moduleId="equivalent-gravity-field"
              moduleTitle="等效重力场"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data Sheet */}
        {activePopover === 'data' && (
          <div className="pointer-events-auto w-full max-w-[340px] liquid-glass-sheet rounded-3xl p-4 text-slate-800">
            <div className="mb-3 flex items-center justify-between border-b border-slate-900/[0.07] pb-2.5">
              <span className="text-[13.5px] font-semibold text-slate-900">
                等效重力场实时数据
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
                  等效重力加速度 g等
                </div>
                <div className="mt-0.5 text-[20px] font-bold tracking-tight text-violet-700 tabular-nums">
                  {telemetry.gEff.toFixed(2)}
                  <span className="ml-1 text-[11px] font-medium text-slate-500">
                    m/s²
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-white/55 px-3 py-2.5">
                <div className="text-[11px] font-medium text-slate-500">
                  等效竖直偏角 θ
                </div>
                <div className="mt-0.5 text-[20px] font-bold tracking-tight text-emerald-700 tabular-nums">
                  {telemetry.eqAngleDeg.toFixed(1)}
                  <span className="ml-0.5 text-[13px] font-semibold text-slate-500">
                    °
                  </span>
                </div>
              </div>
            </div>

            {/* Secondary structured telemetry rows */}
            <div className="space-y-1.5 text-[12px]">
              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">瞬时速率 v</span>
                <span className="font-semibold text-blue-700 tabular-nums">
                  {telemetry.speed.toFixed(2)} m/s
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">轻绳拉力 T</span>
                <span
                  className={`font-semibold tabular-nums ${
                    telemetry.detached ? 'text-orange-600' : 'text-rose-600'
                  }`}
                >
                  {telemetry.detached
                    ? '0.00 N (松绳脱轨)'
                    : `${telemetry.tensionN.toFixed(2)} N`}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">重力 mg / 电场力 qE</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {telemetry.mgN.toFixed(2)} N / {Math.abs(telemetry.qEN).toFixed(2)} N
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">等效斜单摆周期 T</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {telemetry.pendulumPeriodS.toFixed(2)} s
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">等效最高点临界 vmin</span>
                <span className="font-semibold text-rose-700 tabular-nums">
                  {telemetry.vTopCritical.toFixed(2)} m/s
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-900/[0.05]">
                <span className="text-slate-500">等效最低点临界 √(5g等L)</span>
                <span className="font-semibold text-emerald-700 tabular-nums">
                  {telemetry.vBottomCritical.toFixed(2)} m/s
                </span>
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-slate-500">动能 Ek / 等效势能 Ep</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {telemetry.energyK.toFixed(2)} J / {telemetry.energyP.toFixed(2)} J
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Params Sheet */}
        {activePopover === 'params' && (
          <div className="pointer-events-auto w-full max-w-[348px] liquid-glass-sheet rounded-3xl p-4 text-slate-800">
            <div className="mb-3 flex items-center justify-between border-b border-slate-900/[0.07] pb-2.5">
              <span className="text-[13.5px] font-semibold text-slate-900">
                实验参数与场景切换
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

            {/* Dual Mode Selector */}
            <div className="mb-3.5 flex justify-center">
              <SegmentedControl
                options={MODE_OPTIONS}
                value={config.mode}
                onChange={handleModeSwitch}
              />
            </div>

            {/* Sliders */}
            <div className="space-y-3 text-[12px]">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">
                    水平电场 E (负值向左)
                  </span>
                  <span className="font-semibold text-amber-700 tabular-nums">
                    {config.fieldKVm >= 0 ? '+' : ''}
                    {config.fieldKVm.toFixed(1)} kV/m
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={FIELD_MIN_KVM}
                  max={FIELD_MAX_KVM}
                  step={1.25}
                  value={config.fieldKVm}
                  onChange={(e) => {
                    sceneRef.current?.seekTime(0);
                    setConfig((prev) => ({
                      ...prev,
                      fieldKVm: parseFloat(e.target.value),
                    }));
                  }}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">绳长 L</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {config.lengthM.toFixed(2)} m
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={LENGTH_MIN_M}
                  max={LENGTH_MAX_M}
                  step={0.05}
                  value={config.lengthM}
                  onChange={(e) => {
                    sceneRef.current?.seekTime(0);
                    setConfig((prev) => ({
                      ...prev,
                      lengthM: parseFloat(e.target.value),
                    }));
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium text-slate-700">质量 m</span>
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
                    onChange={(e) => {
                      sceneRef.current?.seekTime(0);
                      setConfig((prev) => ({
                        ...prev,
                        massKg: parseFloat(e.target.value),
                      }));
                    }}
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium text-slate-700">电量 q</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {config.chargeUC.toFixed(0)} μC
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={CHARGE_MIN_UC}
                    max={CHARGE_MAX_UC}
                    step={5}
                    value={config.chargeUC}
                    onChange={(e) => {
                      sceneRef.current?.seekTime(0);
                      setConfig((prev) => ({
                        ...prev,
                        chargeUC: parseFloat(e.target.value),
                      }));
                    }}
                  />
                </div>
              </div>

              {config.mode === 'circle' && (
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium text-slate-700">
                      初始切向速度 v₀
                    </span>
                    <span className="font-semibold text-blue-700 tabular-nums">
                      {config.v0.toFixed(2)} m/s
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
              )}

              {/* Toggle equivalent resultant force arrow */}
              <div className="flex items-center justify-between pt-0.5">
                <span className="font-medium text-slate-700">
                  显示等效合力矢量 mg等
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      showResultant: !prev.showResultant,
                    }))
                  }
                  className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                    config.showResultant
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'bg-slate-200/80 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {config.showResultant ? '已开启' : '已关闭'}
                </button>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="mt-3.5 border-t border-slate-900/[0.07] pt-3">
              <div className="mb-2 text-[11px] font-semibold text-slate-500">
                一键典型实验场景
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    applyDemoPreset({
                      mode: 'circle',
                      releaseAngleDeg: Math.round(currentMetrics.eqAngleDeg),
                      v0:
                        Math.ceil((currentMetrics.vBottomCritical + 0.04) * 100) /
                        100,
                    })
                  }
                  className="rounded-xl bg-white/65 px-2.5 py-2 text-left text-[11.5px] font-semibold text-emerald-700 transition hover:bg-white cursor-pointer"
                >
                  临界过圆周 √(5g等L)
                </button>

                <button
                  type="button"
                  onClick={() =>
                    applyDemoPreset({
                      mode: 'circle',
                      releaseAngleDeg: Math.round(currentMetrics.eqAngleDeg),
                      v0:
                        Math.round(currentMetrics.vBottomCritical * 0.84 * 100) /
                        100,
                    })
                  }
                  className="rounded-xl bg-white/65 px-2.5 py-2 text-left text-[11.5px] font-semibold text-orange-700 transition hover:bg-white cursor-pointer"
                >
                  松绳脱轨类抛体
                </button>

                <button
                  type="button"
                  onClick={() =>
                    applyDemoPreset({
                      mode: 'pendulum',
                      massKg: 0.5,
                      chargeUC: 60,
                      fieldKVm: 81.67,
                      releaseAngleDeg: 75,
                      v0: 0,
                    })
                  }
                  className="rounded-xl bg-white/65 px-2.5 py-2 text-left text-[11.5px] font-semibold text-violet-700 transition hover:bg-white cursor-pointer"
                >
                  45° 等效斜单摆
                </button>

                <button
                  type="button"
                  onClick={() =>
                    applyDemoPreset({
                      fieldKVm: -config.fieldKVm || -61.25,
                      releaseAngleDeg:
                        config.mode === 'circle'
                          ? Math.round(-currentMetrics.eqAngleDeg)
                          : Math.round(-currentMetrics.eqAngleDeg - 28),
                    })
                  }
                  className="rounded-xl bg-white/65 px-2.5 py-2 text-left text-[11.5px] font-semibold text-amber-700 transition hover:bg-white cursor-pointer"
                >
                  反转电场方向
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Timeline Dock */}
      <BottomStageBar
        presets={EQUIVALENT_FIELD_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={centerDock}
      />
    </div>
  );
};
