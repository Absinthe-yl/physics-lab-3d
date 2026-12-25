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
import { clampHeightPair, clampSpanForRope, solveDryingRack } from './physics';
import { DryingRackLabels, DryingRackScene } from './DryingRackScene';
import { AnalysisSheet } from './components/AnalysisSheet';
import { ParamsPopover } from './components/ParamsPopover';
import {
  DRYING_RACK_CAMERA_PRESETS,
  DryingRackCameraPresetId,
  DryingRackConfig,
  DryingRackTelemetry,
  INITIAL_DRYING_RACK_CONFIG,
  KnotMode,
  RACK_MAX_HEIGHT_M,
  RACK_MIN_HEIGHT_M,
  RACK_MIN_SPAN_M,
} from './types';

const INITIAL_TELEMETRY = solveDryingRack(INITIAL_DRYING_RACK_CONFIG);

interface DryingRackExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const DryingRackExperiment: React.FC<DryingRackExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DryingRackScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit)
  const leftRingRef = useRef<HTMLDivElement | null>(null);
  const rightRingRef = useRef<HTMLDivElement | null>(null);
  const spanRef = useRef<HTMLDivElement | null>(null);
  const t1Ref = useRef<HTMLDivElement | null>(null);
  const t2Ref = useRef<HTMLDivElement | null>(null);
  const weightRef = useRef<HTMLDivElement | null>(null);
  const theta1Ref = useRef<HTMLDivElement | null>(null);
  const theta2Ref = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<DryingRackConfig>(INITIAL_DRYING_RACK_CONFIG);
  const [telemetry, setTelemetry] = useState<DryingRackTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<DryingRackCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const applySafePatch = useCallback(
    (patch: Partial<DryingRackConfig>, movingEnd: 'left' | 'right' = 'right') => {
      setConfig((prev) => {
        const merged = { ...prev, ...patch };
        const spanM = clampSpanForRope(merged.spanM, merged.ropeLengthM);
        const heights = clampHeightPair(
          merged.leftHeightM,
          merged.rightHeightM,
          spanM,
          merged.ropeLengthM,
          movingEnd
        );
        return { ...merged, spanM, ...heights };
      });
    },
    []
  );

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new DryingRackScene(container, INITIAL_DRYING_RACK_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: DryingRackLabels) => {
        applyProjectedStyle(leftRingRef.current, labels.leftRing);
        applyProjectedStyle(rightRingRef.current, labels.rightRing);
        applyProjectedStyle(spanRef.current, labels.spanLabel);
        applyProjectedStyle(t1Ref.current, labels.t1Label);
        applyProjectedStyle(t2Ref.current, labels.t2Label);
        applyProjectedStyle(weightRef.current, labels.weightLabel);
        applyProjectedStyle(theta1Ref.current, labels.theta1Label);
        applyProjectedStyle(theta2Ref.current, labels.theta2Label);
      },
      onConfigDrag: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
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

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as DryingRackCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_DRYING_RACK_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const maxSpan = Math.min(2.4, Math.round((config.ropeLengthM - 0.16) * 20) / 20);

  // Sleek 1-row iOS 26 Liquid Glass Quick Control Dock (matches LeverExperiment style)
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      {/* Right ring height hB (core experiment: move B up/down -> T stays constant!) */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-blue-700">
          右环 h<sub>B</sub>
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={RACK_MIN_HEIGHT_M}
          max={RACK_MAX_HEIGHT_M}
          step={0.05}
          value={config.rightHeightM}
          onChange={(e) =>
            applySafePatch({ rightHeightM: parseFloat(e.target.value) }, 'right')
          }
          aria-label="右环高度"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.rightHeightM.toFixed(2)} m
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      {/* Pole spacing d (core experiment: increase d -> T rises sharply!) */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-slate-700">杆距 d</span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={RACK_MIN_SPAN_M}
          max={maxSpan}
          step={0.05}
          value={config.spanM}
          onChange={(e) =>
            applySafePatch({ spanM: parseFloat(e.target.value) }, 'right')
          }
          aria-label="两杆间距"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.spanM.toFixed(2)} m
        </span>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (zero React opacity conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={leftRingRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          A {telemetry.leftY.toFixed(2)} m
        </div>

        <div
          ref={rightRingRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          B {telemetry.rightY.toFixed(2)} m
        </div>

        <div
          ref={spanRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium text-slate-700 tabular-nums opacity-0"
        >
          d {config.spanM.toFixed(2)} m   L {config.ropeLengthM.toFixed(2)} m
        </div>

        <div
          ref={t1Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          T₁ {telemetry.t1N.toFixed(1)} N
        </div>

        <div
          ref={t2Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          T₂ {telemetry.t2N.toFixed(1)} N
        </div>

        <div
          ref={weightRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          G {telemetry.weightN.toFixed(1)} N
        </div>

        <div
          ref={theta1Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          {telemetry.theta1Deg.toFixed(1)}°
        </div>

        <div
          ref={theta2Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          {telemetry.theta2Deg.toFixed(1)}°
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Slip-knot vs Fixed-knot Segmented Glass Pill */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {([
                { id: 'slip' as KnotMode, label: '活结' },
                { id: 'fixed' as KnotMode, label: '死结' },
              ]).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => applySafePatch({ knotMode: mode.id })}
                  className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                    config.knotMode === mode.id
                      ? 'liquid-glass-active font-semibold text-slate-900'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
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
              onClick={() => applySafePatch({ showForces: !config.showForces })}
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
                moduleId="drying-rack"
                moduleTitle="晾衣杆模型"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <AnalysisSheet
                config={config}
                telemetry={telemetry}
                onDemoPreset={(patch) => applySafePatch(patch)}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={(patch) =>
                  applySafePatch(
                    patch,
                    patch.leftHeightM !== undefined ? 'left' : 'right'
                  )
                }
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Core Parameter Dock */}
      <BottomStageBar
        presets={DRYING_RACK_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
