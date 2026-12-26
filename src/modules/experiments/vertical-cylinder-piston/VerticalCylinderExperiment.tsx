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
import { computeEquilibriumHeight, evaluateCylinderState } from './physics';
import { CylinderLabels, VerticalCylinderScene } from './VerticalCylinderScene';
import { DataSheet } from './components/DataSheet';
import { ParamsSheet } from './components/ParamsSheet';
import {
  CYLINDER_CAMERA_PRESETS,
  CylinderCameraPresetId,
  CylinderConfig,
  CylinderMode,
  CylinderTelemetry,
  EXTRA_MASS_MAX,
  EXTRA_MASS_MIN,
  INITIAL_CYLINDER_CONFIG,
  T_INITIAL,
  TEMP_MAX,
  TEMP_MIN,
} from './types';

const INITIAL_EQ_H = computeEquilibriumHeight(
  INITIAL_CYLINDER_CONFIG.mode,
  INITIAL_CYLINDER_CONFIG.extraMass,
  INITIAL_CYLINDER_CONFIG.temperature,
  0
);
const INITIAL_TELEMETRY = evaluateCylinderState(INITIAL_CYLINDER_CONFIG, INITIAL_EQ_H);

interface VerticalCylinderExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const VerticalCylinderExperiment: React.FC<VerticalCylinderExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<VerticalCylinderScene | null>(null);

  // 60fps imperative DOM refs for 3D-tracked floating pills (zero React opacity conflict)
  const gasBadgeRef = useRef<HTMLDivElement | null>(null);
  const pistonBadgeRef = useRef<HTMLDivElement | null>(null);
  const fGasRef = useRef<HTMLDivElement | null>(null);
  const fAtmRef = useRef<HTMLDivElement | null>(null);
  const fGravRef = useRef<HTMLDivElement | null>(null);
  const fSpringRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<CylinderConfig>(INITIAL_CYLINDER_CONFIG);
  const [telemetry, setTelemetry] = useState<CylinderTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<CylinderCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'params' | 'data'>(
    'none'
  );

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new VerticalCylinderScene(container, INITIAL_CYLINDER_CONFIG, {
      onTelemetry: (nextTelemetry) => {
        setTelemetry(nextTelemetry);
      },
      onLabels: (labels: CylinderLabels) => {
        applyProjectedStyle(gasBadgeRef.current, labels.gasBadge);
        applyProjectedStyle(pistonBadgeRef.current, labels.pistonBadge);
        applyProjectedStyle(fGasRef.current, labels.fGasLabel);
        applyProjectedStyle(fAtmRef.current, labels.fAtmLabel);
        applyProjectedStyle(fGravRef.current, labels.fGravLabel);
        applyProjectedStyle(fSpringRef.current, labels.fSpringLabel);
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

  const handlePatchConfig = useCallback((patch: Partial<CylinderConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectMode = useCallback((mode: CylinderMode) => {
    setConfig((prev) => ({
      ...prev,
      mode,
      temperature: mode === 'isothermal' ? T_INITIAL : prev.temperature,
    }));
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as CylinderCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_CYLINDER_CONFIG);
    setActivePreset('front');
    sceneRef.current?.resetImmediate(INITIAL_CYLINDER_CONFIG);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  // Context-aware Liquid Glass Quick Dock at bottom center
  const isIsothermal = config.mode === 'isothermal';
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-3.5 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      {/* 3 Mode Selector Pills */}
      <div className="flex items-center justify-center gap-1">
        {(
          [
            { id: 'isothermal', label: '等温加砝码' },
            { id: 'isobaric', label: '等压升降温' },
            { id: 'spring', label: '弹簧联动' },
          ] as const
        ).map((item) => {
          const active = config.mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectMode(item.id)}
              className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition cursor-pointer whitespace-nowrap ${
                active
                  ? item.id === 'isothermal'
                    ? 'bg-emerald-600/92 text-white shadow-xs'
                    : item.id === 'isobaric'
                      ? 'bg-orange-600/92 text-white shadow-xs'
                      : 'bg-indigo-600/92 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      {/* Primary context-aware slider */}
      {isIsothermal ? (
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="shrink-0 text-[12px] font-semibold text-slate-700">
            砝码 Δm
          </span>
          <input
            type="range"
            className="ios-slider min-w-0 flex-1 lg:w-32 lg:flex-none"
            min={EXTRA_MASS_MIN}
            max={EXTRA_MASS_MAX}
            step={1}
            value={config.extraMass}
            onChange={(e) =>
              handlePatchConfig({ extraMass: parseInt(e.target.value, 10) })
            }
            aria-label="叠加砝码质量"
          />
          <span className="w-11 shrink-0 whitespace-nowrap text-right text-[12px] font-semibold text-amber-700 tabular-nums">
            {config.extraMass} kg
          </span>
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="shrink-0 text-[12px] font-semibold text-slate-700">
            温度 T
          </span>
          <input
            type="range"
            className="ios-slider min-w-0 flex-1 lg:w-32 lg:flex-none"
            min={TEMP_MIN}
            max={TEMP_MAX}
            step={5}
            value={config.temperature}
            onChange={(e) =>
              handlePatchConfig({ temperature: parseInt(e.target.value, 10) })
            }
            aria-label="气体温度"
          />
          <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-semibold text-orange-700 tabular-nums">
            {config.temperature} K
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (zero React inline opacity conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={gasBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          p {telemetry.pressureKpa.toFixed(1)} kPa  T {Math.round(telemetry.temperatureK)} K
        </div>

        <div
          ref={pistonBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          h {telemetry.heightCm.toFixed(1)} cm
        </div>

        <div
          ref={fGasRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          pS {telemetry.fGasUp.toFixed(0)} N
        </div>

        <div
          ref={fAtmRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-sky-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          p₀S {telemetry.fAtmDown.toFixed(0)} N
        </div>

        <div
          ref={fGravRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {telemetry.extraMass > 0 ? '(m+Δm)g' : 'mg'} {telemetry.fGravityDown.toFixed(0)} N
        </div>

        <div
          ref={fSpringRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-indigo-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F弹 {Math.abs(telemetry.fSpringDown).toFixed(0)} N
        </div>
      </div>

      {/* Mobile + Desktop Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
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
            onClick={() => handlePatchConfig({ showForces: !config.showForces })}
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
              moduleId="vertical-cylinder-piston"
              moduleTitle="竖直气缸与活塞模型"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <ParamsSheet
              config={config}
              onChange={handlePatchConfig}
              onSelectMode={handleSelectMode}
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

      {/* Bottom Floating Camera Presets & Mode/Parameter Dock */}
      <BottomStageBar
        presets={CYLINDER_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
