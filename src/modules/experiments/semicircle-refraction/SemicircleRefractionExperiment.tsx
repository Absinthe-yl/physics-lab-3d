import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, NotebookPen, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { DataSheet } from './components/DataSheet';
import { ParamsSheet } from './components/ParamsSheet';
import {
  clampIncidentAngleDeg,
  clampRefractiveIndex,
  computeCriticalAngleDeg,
  solveSemicircleRefraction,
} from './physics';
import {
  SemicircleRefractionLabels,
  SemicircleRefractionScene,
} from './SemicircleRefractionScene';
import {
  ANGLE_MAX_DEG,
  ANGLE_MIN_DEG,
  IncidenceMode,
  INITIAL_SEMICIRCLE_CONFIG,
  SEMICIRCLE_CAMERA_PRESETS,
  SemicircleCameraPresetId,
  SemicircleRefractionConfig,
  SemicircleRefractionTelemetry,
} from './types';

const INITIAL_TELEMETRY = solveSemicircleRefraction(INITIAL_SEMICIRCLE_CONFIG);

interface SemicircleRefractionExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const SemicircleRefractionExperiment: React.FC<
  SemicircleRefractionExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SemicircleRefractionScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit)
  const incLabelRef = useRef<HTMLDivElement | null>(null);
  const reflLabelRef = useRef<HTMLDivElement | null>(null);
  const refrLabelRef = useRef<HTMLDivElement | null>(null);
  const critLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<SemicircleRefractionConfig>(
    INITIAL_SEMICIRCLE_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<SemicircleRefractionTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] =
    useState<SemicircleCameraPresetId>('oblique');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'params' | 'data'
  >('none');

  const applyPatch = useCallback((patch: Partial<SemicircleRefractionConfig>) => {
    setConfig((prev) => {
      const merged = { ...prev, ...patch };
      return {
        ...merged,
        refractiveIndex: clampRefractiveIndex(merged.refractiveIndex),
        incidentAngleDeg: clampIncidentAngleDeg(merged.incidentAngleDeg),
      };
    });
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new SemicircleRefractionScene(
      container,
      INITIAL_SEMICIRCLE_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: SemicircleRefractionLabels) => {
          applyProjectedStyle(incLabelRef.current, labels.incidentLabel);
          applyProjectedStyle(reflLabelRef.current, labels.reflectedLabel);
          applyProjectedStyle(refrLabelRef.current, labels.refractedLabel);
          applyProjectedStyle(critLabelRef.current, labels.criticalLabel);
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
    const id = presetId as SemicircleCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_SEMICIRCLE_CONFIG);
    setActivePreset('oblique');
    sceneRef.current?.setCameraPreset('oblique');
  }, []);

  const handleJumpToCritical = useCallback(() => {
    const crit = computeCriticalAngleDeg(config.refractiveIndex);
    applyPatch({
      mode: 'glass-to-air',
      incidentAngleDeg: clampIncidentAngleDeg(crit),
    });
  }, [config.refractiveIndex, applyPatch]);

  const { primary, red, violet } = telemetry;

  // Format refracted floating pill cleanly for both single & dual-color modes
  let refractedBadgeText = '';
  if (config.dualColor) {
    if (violet.isTIR && red.isTIR) {
      refractedBadgeText = '红紫光均全反射';
    } else if (violet.isTIR && red.refractedAngleDeg !== null) {
      refractedBadgeText = `紫全反射 红 r = ${red.refractedAngleDeg.toFixed(1)}°`;
    } else if (red.refractedAngleDeg !== null && violet.refractedAngleDeg !== null) {
      refractedBadgeText = `r红 ${red.refractedAngleDeg.toFixed(1)}° r紫 ${violet.refractedAngleDeg.toFixed(1)}°`;
    }
  } else {
    refractedBadgeText =
      primary.refractedAngleDeg !== null
        ? `r = ${primary.refractedAngleDeg.toFixed(1)}°`
        : '全反射';
  }

  // Bottom quick dock: incident angle i slider + one-click jump to critical angle C
  const controlDock = (
    <div className="liquid-glass flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 rounded-[22px] sm:rounded-full px-4 sm:px-5 py-2.5 sm:py-2 text-slate-900">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="shrink-0 text-[12px] font-semibold text-rose-600">
          入射角 i
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 sm:w-40 sm:flex-none"
          min={ANGLE_MIN_DEG}
          max={ANGLE_MAX_DEG}
          step={0.5}
          value={config.incidentAngleDeg}
          onChange={(e) =>
            applyPatch({ incidentAngleDeg: parseFloat(e.target.value) })
          }
          aria-label="入射角"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12.5px] font-semibold text-slate-800 tabular-nums">
          {config.incidentAngleDeg.toFixed(1)}°
        </span>
      </div>

      <div className="hidden sm:block h-5 w-px shrink-0 bg-slate-900/10" />

      <button
        type="button"
        onClick={handleJumpToCritical}
        className="shrink-0 rounded-full bg-rose-600/92 px-3.5 py-1.5 text-[12px] font-medium text-white shadow-xs transition hover:bg-rose-600 active:scale-95 cursor-pointer tabular-nums"
      >
        一键到临界角 C ({primary.criticalAngleDeg.toFixed(1)}°)
      </button>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (Tailwind opacity-0 avoids inline style override) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={incLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          i = {primary.incidentAngleDeg.toFixed(1)}°
        </div>

        <div
          ref={reflLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums opacity-0"
        >
          i&apos; = {primary.reflectedAngleDeg.toFixed(1)}°
        </div>

        <div
          ref={refrLabelRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-md tabular-nums opacity-0 ${
            primary.isTIR
              ? 'bg-rose-600/90 text-white'
              : 'liquid-glass text-sky-700'
          }`}
        >
          {refractedBadgeText}
        </div>

        <div
          ref={critLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/86 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          临界角 C = {primary.criticalAngleDeg.toFixed(1)}°
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (clears top-left Home button on mobile) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Incidence Direction Segmented Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'glass-to-air' as IncidenceMode, label: '玻璃 → 空气' },
                { id: 'air-to-glass' as IncidenceMode, label: '空气 → 玻璃' },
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

          <button
            type="button"
            onClick={() => applyPatch({ dualColor: !config.dualColor })}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              config.dualColor
                ? 'bg-violet-600 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <Sparkles className="hidden sm:block h-3.5 w-3.5" />
            红紫对比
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
              moduleId="semicircle-refraction"
              moduleTitle="半圆形玻璃砖与全反射"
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
              config={config}
              telemetry={telemetry}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Incident Angle Dock */}
      <BottomStageBar
        presets={SEMICIRCLE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
