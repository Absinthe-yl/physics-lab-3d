import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { DataSheet } from './components/DataSheet';
import { ParamsSheet } from './components/ParamsSheet';
import { SinGraphCard } from './components/SinGraphCard';
import {
  clampIncidentAngleDeg,
  clampRefractiveIndex,
  clampThicknessCm,
  solveParallelGlass,
} from './physics';
import {
  ParallelGlassLabels,
  ParallelGlassScene,
} from './ParallelGlassScene';
import {
  ANGLE_MAX_DEG,
  ANGLE_MIN_DEG,
  D_MAX_CM,
  D_MIN_CM,
  INITIAL_PARALLEL_GLASS_CONFIG,
  PARALLEL_GLASS_CAMERA_PRESETS,
  ParallelGlassCameraPresetId,
  ParallelGlassConfig,
  ParallelGlassMode,
  ParallelGlassTelemetry,
} from './types';

const INITIAL_TELEMETRY = solveParallelGlass(INITIAL_PARALLEL_GLASS_CONFIG);

interface ParallelGlassExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const ParallelGlassExperiment: React.FC<
  ParallelGlassExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ParallelGlassScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit)
  const incLabelRef = useRef<HTMLDivElement | null>(null);
  const refrLabelRef = useRef<HTMLDivElement | null>(null);
  const exitLabelRef = useRef<HTMLDivElement | null>(null);
  const deltaXLabelRef = useRef<HTMLDivElement | null>(null);
  const errorLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<ParallelGlassConfig>(
    INITIAL_PARALLEL_GLASS_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<ParallelGlassTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] =
    useState<ParallelGlassCameraPresetId>('oblique');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'params' | 'data'
  >('none');

  const applyPatch = useCallback((patch: Partial<ParallelGlassConfig>) => {
    setConfig((prev) => {
      const merged = { ...prev, ...patch };
      return {
        ...merged,
        refractiveIndex: clampRefractiveIndex(merged.refractiveIndex),
        thicknessCm: clampThicknessCm(merged.thicknessCm),
        incidentAngleDeg: clampIncidentAngleDeg(merged.incidentAngleDeg),
      };
    });
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new ParallelGlassScene(
      container,
      INITIAL_PARALLEL_GLASS_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: ParallelGlassLabels) => {
          applyProjectedStyle(incLabelRef.current, labels.incidentLabel);
          applyProjectedStyle(refrLabelRef.current, labels.refractedLabel);
          applyProjectedStyle(exitLabelRef.current, labels.exitLabel);
          applyProjectedStyle(deltaXLabelRef.current, labels.deltaXLabel);
          applyProjectedStyle(errorLabelRef.current, labels.errorLabel);
        },
        onConfigDrag: (patch) => {
          setConfig((prev) => ({ ...prev, ...patch }));
        },
      }
    );

    sceneRef.current = scene;
    return () => {
      sceneRef.current?.dispose();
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
    const id = presetId as ParallelGlassCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_PARALLEL_GLASS_CONFIG);
    setActivePreset('oblique');
    sceneRef.current?.setCameraPreset('oblique');
  }, []);

  // Bottom quick dock: incident angle i & glass thickness d sliders
  const controlDock = (
    <div className="liquid-glass flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3.5 rounded-[22px] sm:rounded-full px-4 sm:px-5 py-2.5 sm:py-2 text-slate-900">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-rose-600">
          入射角 i
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 sm:w-32 sm:flex-none"
          min={ANGLE_MIN_DEG}
          max={ANGLE_MAX_DEG}
          step={0.5}
          value={config.incidentAngleDeg}
          onChange={(e) =>
            applyPatch({ incidentAngleDeg: parseFloat(e.target.value) })
          }
          aria-label="入射角"
        />
        <span className="w-11 shrink-0 whitespace-nowrap text-right text-[12.5px] font-semibold text-slate-800 tabular-nums">
          {config.incidentAngleDeg.toFixed(1)}°
        </span>
      </div>

      <div className="hidden sm:block h-5 w-px shrink-0 bg-slate-900/10" />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-emerald-700">
          厚度 d
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 sm:w-28 sm:flex-none"
          min={D_MIN_CM}
          max={D_MAX_CM}
          step={0.1}
          value={config.thicknessCm}
          onChange={(e) =>
            applyPatch({ thicknessCm: parseFloat(e.target.value) })
          }
          aria-label="玻璃砖厚度"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12.5px] font-semibold text-slate-800 tabular-nums">
          {config.thicknessCm.toFixed(1)} cm
        </span>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* Always-Visible Desktop Mini sin i - sin r Linear Graph */}
      <SinGraphCard telemetry={telemetry} />

      {/* 3D-Tracked Liquid Glass Mini-Pills (hidden in focusMode) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={incLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          {config.mode === 'pins'
            ? `P₁ P₂  i = ${telemetry.incidentAngleDeg.toFixed(1)}°`
            : `i = ${telemetry.incidentAngleDeg.toFixed(1)}°`}
        </div>

        <div
          ref={refrLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          r = {telemetry.refractedAngleDeg.toFixed(1)}°
        </div>

        <div
          ref={exitLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          {config.mode === 'pins'
            ? `P₃ P₄  i' = ${telemetry.exitAngleDeg.toFixed(1)}° 平行`
            : `i' = ${telemetry.exitAngleDeg.toFixed(1)}° 平行出射`}
        </div>

        <div
          ref={deltaXLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          侧移 Δx = {telemetry.lateralShiftCm.toFixed(2)} cm
        </div>

        <div
          ref={errorLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-orange-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          r测 = {telemetry.measuredRefractedDeg.toFixed(1)}° 偏大 n测 ={' '}
          {telemetry.measuredN.toFixed(2)} 偏小
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (Mobile + Desktop layout contract) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Experiment Mode Segmented Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'ray' as ParallelGlassMode, label: '光路与侧移' },
                { id: 'pins' as ParallelGlassMode, label: '插针法实验' },
              ]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => applyPatch({ mode: item.id })}
                className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                  config.mode === item.id
                    ? 'liquid-glass-active font-semibold text-slate-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {config.mode === 'pins' && (
            <button
              type="button"
              onClick={() =>
                applyPatch({ boundaryShiftError: !config.boundaryShiftError })
              }
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.boundaryShiftError
                  ? 'bg-orange-600 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <AlertTriangle className="hidden sm:block h-3.5 w-3.5" />
              偏移误差
            </button>
          )}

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
              moduleId="parallel-glass-refraction"
              moduleTitle="平行玻璃砖与插针法测折射率"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <ParamsSheet
              config={config}
              onChange={applyPatch}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <DataSheet
              telemetry={telemetry}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Quick Controls */}
      <BottomStageBar
        presets={PARALLEL_GLASS_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
