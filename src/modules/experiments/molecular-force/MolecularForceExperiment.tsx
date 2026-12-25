import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  MoveHorizontal,
  NotebookPen,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { clampSeparation, evaluateMolecularState } from './physics';
import { MolecularForceScene, MolecularLabels } from './MolecularForceScene';
import { DataSheet } from './components/DataSheet';
import {
  INITIAL_MOLECULAR_CONFIG,
  MOLECULAR_CAMERA_PRESETS,
  MolecularCameraPresetId,
  MolecularConfig,
  MolecularTelemetry,
  R_EQ,
  R_MAX,
  R_MIN,
} from './types';

const INITIAL_TELEMETRY = evaluateMolecularState(INITIAL_MOLECULAR_CONFIG.rRatio);

interface MolecularForceExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const MolecularForceExperiment: React.FC<MolecularForceExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<MolecularForceScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit/oscillation)
  const molARef = useRef<HTMLDivElement | null>(null);
  const molBRef = useRef<HTMLDivElement | null>(null);
  const eqRef = useRef<HTMLDivElement | null>(null);
  const fRepRef = useRef<HTMLDivElement | null>(null);
  const fAttRef = useRef<HTMLDivElement | null>(null);
  const fNetRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<MolecularConfig>(INITIAL_MOLECULAR_CONFIG);
  const [telemetry, setTelemetry] = useState<MolecularTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<MolecularCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new MolecularForceScene(container, INITIAL_MOLECULAR_CONFIG, {
      onTelemetry: (nextTelemetry) => {
        setTelemetry(nextTelemetry);
      },
      onLabels: (labels: MolecularLabels) => {
        applyProjectedStyle(molARef.current, labels.moleculeA);
        applyProjectedStyle(molBRef.current, labels.moleculeB);
        applyProjectedStyle(eqRef.current, labels.eqMarker);
        applyProjectedStyle(fRepRef.current, labels.fRepLabel);
        applyProjectedStyle(fAttRef.current, labels.fAttLabel);
        applyProjectedStyle(fNetRef.current, labels.fNetLabel);
      },
      onSeparationChange: (rRatio, isOscillating) => {
        setConfig((prev) => ({
          ...prev,
          rRatio,
          freeOscillation: isOscillating ? true : prev.freeOscillation,
        }));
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

  const handleSliderChange = useCallback((rRatio: number) => {
    const clamped = clampSeparation(rRatio);
    setConfig((prev) => ({
      ...prev,
      rRatio: clamped,
      freeOscillation: false,
    }));
    sceneRef.current?.setSeparationImmediate(clamped);
  }, []);

  const handleToggleOscillation = useCallback(() => {
    setConfig((prev) => {
      const nextOsc = !prev.freeOscillation;
      const nextR =
        nextOsc && Math.abs(prev.rRatio - R_EQ) < 0.015 ? 1.38 : prev.rRatio;
      return {
        ...prev,
        rRatio: nextR,
        freeOscillation: nextOsc,
      };
    });
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as MolecularCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_MOLECULAR_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setSeparationImmediate(INITIAL_MOLECULAR_CONFIG.rRatio);
    sceneRef.current?.setCameraPreset('front');
  }, []);

  // Sleek 1-slider Liquid Glass Quick Dock with 3 physics regime jump buttons
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-3.5 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="shrink-0 text-[12px] font-semibold text-slate-700">
          分子间距 r / r₀
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-36 lg:flex-none"
          min={R_MIN}
          max={R_MAX}
          step={0.01}
          value={telemetry.rRatio}
          onChange={(e) => handleSliderChange(parseFloat(e.target.value))}
          aria-label="分子间距"
        />
        <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-semibold text-slate-800 tabular-nums">
          {telemetry.rRatio.toFixed(2)} r₀
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      <div className="flex items-center justify-center gap-1">
        <button
          type="button"
          onClick={() => handleSliderChange(0.88)}
          className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition cursor-pointer ${
            telemetry.regime === 'repulsive'
              ? 'bg-rose-600/90 text-white shadow-xs'
              : 'text-rose-700 hover:bg-white/70'
          }`}
        >
          r &lt; r₀ 斥力
        </button>
        <button
          type="button"
          onClick={() => handleSliderChange(R_EQ)}
          className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition cursor-pointer ${
            telemetry.regime === 'equilibrium'
              ? 'bg-emerald-600/90 text-white shadow-xs'
              : 'text-emerald-700 hover:bg-white/70'
          }`}
        >
          r = r₀ 平衡
        </button>
        <button
          type="button"
          onClick={() => handleSliderChange(1.32)}
          className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition cursor-pointer ${
            telemetry.regime === 'attractive'
              ? 'bg-blue-600/90 text-white shadow-xs'
              : 'text-blue-700 hover:bg-white/70'
          }`}
        >
          r &gt; r₀ 引力
        </button>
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
          ref={molARef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 opacity-0"
        >
          分子 A 固定
        </div>

        <div
          ref={molBRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          分子 B  {telemetry.rRatio.toFixed(2)} r₀
        </div>

        <div
          ref={eqRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-700 opacity-0"
        >
          平衡位置 r₀
        </div>

        <div
          ref={fRepRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F斥 {telemetry.fRepulsive.toFixed(1)}
        </div>

        <div
          ref={fAttRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F引 {telemetry.fAttractive.toFixed(1)}
        </div>

        <div
          ref={fNetRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0 ${
            telemetry.fNet > 0 ? 'bg-amber-600/92' : 'bg-emerald-600/92'
          }`}
        >
          F合 {Math.abs(telemetry.fNet).toFixed(1)}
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
              onClick={handleToggleOscillation}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.freeOscillation
                  ? 'bg-emerald-600/92 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              {config.freeOscillation ? (
                <Pause className="hidden sm:block h-3.5 w-3.5" />
              ) : (
                <Activity className="hidden sm:block h-3.5 w-3.5" />
              )}
              {config.freeOscillation ? '停止振动' : '释放自由振动'}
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
                setConfig((prev) => ({ ...prev, showForces: !prev.showForces }))
              }
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showForces
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <MoveHorizontal className="hidden sm:block h-3.5 w-3.5" />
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
                moduleId="molecular-force"
                moduleTitle="分子力与分子势能"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <DataSheet
                telemetry={telemetry}
                onJumpSeparation={handleSliderChange}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Core Parameter Dock */}
      <BottomStageBar
        presets={MOLECULAR_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
