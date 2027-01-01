import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, NotebookPen, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { CircuitSchematicCard } from '../../../core/ui/CircuitSchematicCard';
import { CircuitMeasurementSchematic } from '../../../core/ui/CircuitSchematics';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { DataSheet } from './components/DataSheet';
import { ParamsSheet } from './components/ParamsSheet';
import {
  CircuitMeasurementLabels,
  CircuitMeasurementScene,
} from './CircuitMeasurementScene';
import { solveCircuitMeasurement } from './physics';
import {
  CIRCUIT_CAMERA_PRESETS,
  CircuitCameraPresetId,
  CircuitMeasurementConfig,
  CircuitMeasurementTelemetry,
  EmfWiring,
  INITIAL_CIRCUIT_CONFIG,
  MeasurementMode,
  ResistanceWiring,
} from './types';

const INITIAL_TELEMETRY = solveCircuitMeasurement(INITIAL_CIRCUIT_CONFIG);

function formatCompactCurrent(iA: number): string {
  if (iA < 0.1) return `${(iA * 1000).toFixed(1)} mA`;
  return `${iA.toFixed(2)} A`;
}

interface CircuitMeasurementExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const CircuitMeasurementExperiment: React.FC<
  CircuitMeasurementExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CircuitMeasurementScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during orbit/animation)
  const batteryLabelRef = useRef<HTMLDivElement | null>(null);
  const ammeterLabelRef = useRef<HTMLDivElement | null>(null);
  const voltmeterLabelRef = useRef<HTMLDivElement | null>(null);
  const rxLabelRef = useRef<HTMLDivElement | null>(null);
  const wiperLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<CircuitMeasurementConfig>(
    INITIAL_CIRCUIT_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<CircuitMeasurementTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] =
    useState<CircuitCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'notes' | 'data' | 'params'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new CircuitMeasurementScene(
      container,
      INITIAL_CIRCUIT_CONFIG,
      {
        onTelemetry: (next) => {
          setTelemetry(next);
        },
        onWiperChange: (wiperPos) => {
          setConfig((prev) =>
            Math.abs(prev.wiperPos - wiperPos) > 0.001
              ? { ...prev, wiperPos }
              : prev
          );
        },
        onLabels: (labels: CircuitMeasurementLabels) => {
          applyProjectedStyle(batteryLabelRef.current, labels.batteryLabel);
          applyProjectedStyle(ammeterLabelRef.current, labels.ammeterLabel);
          applyProjectedStyle(voltmeterLabelRef.current, labels.voltmeterLabel);
          applyProjectedStyle(rxLabelRef.current, labels.rxLabel);
          applyProjectedStyle(wiperLabelRef.current, labels.wiperLabel);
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

  const handlePatchConfig = useCallback(
    (patch: Partial<CircuitMeasurementConfig>) => {
      setConfig((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as CircuitCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_CIRCUIT_CONFIG);
    setActivePreset('front');
    sceneRef.current?.resetInstrumentPositions();
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const isRes = config.mode === 'resistance';
  const currentWiringIsInternal = isRes
    ? config.resistanceWiring === 'internal'
    : config.emfWiring === 'source-internal';

  const handleSelectWiring = useCallback(
    (kind: 'internal' | 'external') => {
      setConfig((prev) => {
        if (prev.mode === 'resistance') {
          const resistanceWiring: ResistanceWiring = kind;
          return { ...prev, resistanceWiring };
        }
        const emfWiring: EmfWiring =
          kind === 'internal' ? 'source-internal' : 'source-external';
        return { ...prev, emfWiring };
      });
    },
    []
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Floating Liquid Glass Labels */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={batteryLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums opacity-0"
        >
          {isRes
            ? `电源 ${config.resEmfV.toFixed(1)} V`
            : `待测电源 ${config.emfTrueV.toFixed(1)} V`}
        </div>

        <div
          ref={ammeterLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          电流表 {formatCompactCurrent(telemetry.iMeasuredA)}
        </div>

        <div
          ref={voltmeterLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums opacity-0"
        >
          电压表 {telemetry.uMeasuredV.toFixed(2)} V
        </div>

        <div
          ref={rxLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums opacity-0"
        >
          R<sub>x</sub> = {config.rxOhm.toFixed(0)} Ω
        </div>

        <div
          ref={wiperLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-800 tabular-nums opacity-0"
        >
          滑片 P {telemetry.rRheostatOhm.toFixed(1)} Ω
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Experiment Mode Segmented Glass Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {(
              [
                { id: 'resistance' as MeasurementMode, label: '测电阻' },
                { id: 'emf' as MeasurementMode, label: '测电动势' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handlePatchConfig({ mode: m.id })}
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

          {/* Wiring Toggle Segmented Glass Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            <button
              type="button"
              onClick={() => handleSelectWiring('internal')}
              className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                currentWiringIsInternal
                  ? 'liquid-glass-active font-semibold text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              内接
            </button>
            <button
              type="button"
              onClick={() => handleSelectWiring('external')}
              className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                !currentWiringIsInternal
                  ? 'liquid-glass-active font-semibold text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              外接
            </button>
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
              moduleId="circuit-measurement"
              moduleTitle="伏安法测电阻与测电动势"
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

        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <ParamsSheet
              config={config}
              telemetry={telemetry}
              onChange={handlePatchConfig}
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}
      </div>

      {/* Top-Left Live Circuit Schematic */}
      <CircuitSchematicCard
        subtitle={
          config.mode === 'resistance'
            ? config.resistanceWiring === 'internal'
              ? '伏安测电阻（电流表内接）'
              : '伏安测电阻（电流表外接）'
            : config.emfWiring === 'source-external'
              ? '测电动势（相对电源外接）'
              : '测电动势（相对电源内接）'
        }
      >
        <CircuitMeasurementSchematic
          mode={config.mode}
          resistanceWiring={config.resistanceWiring}
          emfWiring={config.emfWiring}
        />
      </CircuitSchematicCard>

      {/* Bottom Floating Camera Presets & Focus Mode Toggle */}
      <BottomStageBar
        presets={CIRCUIT_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};
