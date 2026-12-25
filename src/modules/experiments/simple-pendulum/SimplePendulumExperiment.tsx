import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  MoveVertical,
  NotebookPen,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { computeMeasuredG } from './physics';
import {
  buildInitialTelemetry,
  SimplePendulumLabels,
  SimplePendulumScene,
} from './SimplePendulumScene';
import { DataSheet } from './components/DataSheet';
import { ParamsPopover } from './components/ParamsPopover';
import {
  INITIAL_SIMPLE_PENDULUM_CONFIG,
  MAX_STRING_LENGTH_M,
  MIN_STRING_LENGTH_M,
  PendulumDataPoint,
  SIMPLE_PENDULUM_CAMERA_PRESETS,
  SimplePendulumCameraPresetId,
  SimplePendulumConfig,
  SimplePendulumTelemetry,
} from './types';

const INITIAL_TELEMETRY = buildInitialTelemetry(INITIAL_SIMPLE_PENDULUM_CONFIG);

interface SimplePendulumExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const SimplePendulumExperiment: React.FC<SimplePendulumExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SimplePendulumScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders)
  const pivotRef = useRef<HTMLDivElement | null>(null);
  const angleRef = useRef<HTMLDivElement | null>(null);
  const photogateRef = useRef<HTMLDivElement | null>(null);
  const mgRef = useRef<HTMLDivElement | null>(null);
  const tensionRef = useRef<HTMLDivElement | null>(null);
  const restoringRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<SimplePendulumConfig>(INITIAL_SIMPLE_PENDULUM_CONFIG);
  const [telemetry, setTelemetry] = useState<SimplePendulumTelemetry>(INITIAL_TELEMETRY);
  const [dataPoints, setDataPoints] = useState<PendulumDataPoint[]>([]);
  const [activePreset, setActivePreset] = useState<SimplePendulumCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const nextPointIdRef = useRef(1);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new SimplePendulumScene(container, INITIAL_SIMPLE_PENDULUM_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: SimplePendulumLabels) => {
        applyProjectedStyle(pivotRef.current, labels.pivot);
        applyProjectedStyle(angleRef.current, labels.angle);
        applyProjectedStyle(photogateRef.current, labels.photogate);
        applyProjectedStyle(mgRef.current, labels.mg);
        applyProjectedStyle(tensionRef.current, labels.tension);
        applyProjectedStyle(restoringRef.current, labels.restoring);
      },
      onReleaseAngleChange: (angleDeg: number) => {
        setConfig((prev) => ({ ...prev, releaseAngleDeg: angleDeg }));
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

  const updateConfig = useCallback((patch: Partial<SimplePendulumConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as SimplePendulumCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleToggleMeasure = useCallback(() => {
    sceneRef.current?.toggleMeasurement();
  }, []);

  const handleRecordPoint = useCallback(() => {
    const periodS = telemetry.measuredPeriodS ?? telemetry.theoreticalPeriodS;
    const effectiveLengthM = telemetry.effectiveLengthM;
    const point: PendulumDataPoint = {
      id: nextPointIdRef.current++,
      stringLengthM: config.stringLengthM,
      effectiveLengthM,
      periodS,
      periodSqS2: periodS * periodS,
      measuredG: computeMeasuredG(effectiveLengthM, periodS),
      cycleCount: Math.max(1, telemetry.cycleCount),
    };
    setDataPoints((prev) => [...prev, point]);
    setActivePopover('data');
  }, [config.stringLengthM, telemetry]);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_SIMPLE_PENDULUM_CONFIG);
    setDataPoints([]);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
    sceneRef.current?.releaseFromAngle(INITIAL_SIMPLE_PENDULUM_CONFIG.releaseAngleDeg);
  }, []);

  // Sleek 1-row iOS 26 Liquid Glass Quick Dock
  const controlDock = (
    <div className="liquid-glass flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3.5 rounded-[22px] sm:rounded-full px-4 sm:px-5 py-2.5 sm:py-2 text-slate-900">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-slate-800">摆长 l</span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-32 lg:flex-none"
          min={MIN_STRING_LENGTH_M}
          max={MAX_STRING_LENGTH_M}
          step={0.02}
          value={config.stringLengthM}
          onChange={(e) => updateConfig({ stringLengthM: parseFloat(e.target.value) })}
          aria-label="摆长"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.stringLengthM.toFixed(2)} m
        </span>
      </div>

      <div className="h-px w-full sm:h-5 sm:w-px shrink-0 bg-slate-900/10" />

      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={handleToggleMeasure}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition active:scale-95 cursor-pointer tabular-nums ${
            telemetry.isMeasuring
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white/75 text-slate-800 ring-1 ring-slate-900/[0.08] hover:bg-white'
          }`}
        >
          <Timer className="h-3.5 w-3.5" />
          {telemetry.isMeasuring ? `计时中 N=${telemetry.cycleCount}` : '测量周期'}
        </button>

        <button
          type="button"
          onClick={handleRecordPoint}
          className="flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-[12px] font-medium text-white transition hover:bg-slate-800 active:scale-95 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          记录数据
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
          ref={pivotRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 opacity-0"
        >
          悬点 O
        </div>

        <div
          ref={angleRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 tabular-nums opacity-0"
        >
          θ {Math.abs(telemetry.thetaDeg).toFixed(1)}°
        </div>

        <div
          ref={photogateRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors opacity-0 ${
            telemetry.photogateFlash > 0.25 ? 'text-emerald-700' : 'text-slate-600'
          }`}
        >
          最低点计时
        </div>

        <div
          ref={mgRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg
        </div>

        <div
          ref={tensionRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          T
        </div>

        <div
          ref={restoringRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-700/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F回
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
                moduleId="simple-pendulum"
                moduleTitle="单摆测重力加速度"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <DataSheet
                config={config}
                telemetry={telemetry}
                dataPoints={dataPoints}
                onToggleOmitRadius={(omit) => updateConfig({ omitRadiusError: omit })}
                onRecordPoint={handleRecordPoint}
                onClearPoints={() => setDataPoints([])}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={updateConfig}
                onRelease={() => sceneRef.current?.releaseFromAngle(config.releaseAngleDeg)}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Core Control Dock */}
      <BottomStageBar
        presets={SIMPLE_PENDULUM_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
