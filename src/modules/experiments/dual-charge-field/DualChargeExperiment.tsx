import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Layers, NotebookPen, RotateCcw, Waves } from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { FieldAnalysisSheet } from './components/FieldAnalysisSheet';
import { DualChargeLabels, DualChargeScene } from './DualChargeScene';
import { clampProbePosition, evaluateField } from './physics';
import {
  ChargeMode,
  DUAL_CHARGE_CAMERA_PRESETS,
  DualChargeCameraPresetId,
  DualChargeConfig,
  DualChargeTelemetry,
  INITIAL_DUAL_CHARGE_CONFIG,
  MAX_HALF_SPACING_M,
  MIN_HALF_SPACING_M,
} from './types';

const INITIAL_TELEMETRY = evaluateField(
  INITIAL_DUAL_CHARGE_CONFIG.probeX,
  INITIAL_DUAL_CHARGE_CONFIG.probeY,
  INITIAL_DUAL_CHARGE_CONFIG.halfSpacing,
  INITIAL_DUAL_CHARGE_CONFIG.mode
);

interface DualChargeExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const DualChargeExperiment: React.FC<DualChargeExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DualChargeScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit)
  const leftChargeRef = useRef<HTMLDivElement | null>(null);
  const rightChargeRef = useRef<HTMLDivElement | null>(null);
  const probeBadgeRef = useRef<HTMLDivElement | null>(null);
  const fieldVecRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<DualChargeConfig>(INITIAL_DUAL_CHARGE_CONFIG);
  const [telemetry, setTelemetry] = useState<DualChargeTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<DualChargeCameraPresetId>('iso');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'notes'>('none');

  const updateConfig = useCallback((patch: Partial<DualChargeConfig>) => {
    setConfig((prev) => {
      const merged = { ...prev, ...patch };
      const clamped = clampProbePosition(merged.probeX, merged.probeY, merged.halfSpacing);
      return {
        ...merged,
        probeX: clamped.x,
        probeY: clamped.y,
      };
    });
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new DualChargeScene(container, INITIAL_DUAL_CHARGE_CONFIG, {
      onTelemetry: (nextTel) => {
        setTelemetry(nextTel);
      },
      onLabels: (labels: DualChargeLabels) => {
        applyProjectedStyle(leftChargeRef.current, labels.leftCharge);
        applyProjectedStyle(rightChargeRef.current, labels.rightCharge);
        applyProjectedStyle(probeBadgeRef.current, labels.probeBadge);
        applyProjectedStyle(fieldVecRef.current, labels.fieldVecLabel);
      },
      onProbeDrag: (probeX, probeY) => {
        if (!sceneRef.current) return;
        setConfig((prev) => ({ ...prev, probeX, probeY }));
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
    const id = presetId as DualChargeCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_DUAL_CHARGE_CONFIG);
    setActivePreset('iso');
    sceneRef.current?.setCameraPreset('iso');
  }, []);

  const handleSnapProbe = useCallback(
    (x: number, y: number) => {
      updateConfig({ probeX: x, probeY: y });
    },
    [updateConfig]
  );

  // Sleek 1-row iOS 26 Liquid Glass Quick Control Dock
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-2.5 md:py-2 text-slate-900">
      {/* Charge spacing 2a slider */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-slate-700">电荷间距 2a</span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={MIN_HALF_SPACING_M * 2}
          max={MAX_HALF_SPACING_M * 2}
          step={0.1}
          value={Number((config.halfSpacing * 2).toFixed(1))}
          onChange={(e) =>
            updateConfig({ halfSpacing: parseFloat(e.target.value) / 2 })
          }
          aria-label="电荷间距 2a"
        />
        <span className="w-11 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {(config.halfSpacing * 2).toFixed(1)} m
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      {/* Quick probe snap buttons */}
      <div className="flex items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => handleSnapProbe(0, 0)}
          className="rounded-full bg-white/75 px-2.5 py-1 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white hover:text-slate-950 active:scale-95 cursor-pointer"
        >
          中点 O
        </button>
        <button
          type="button"
          onClick={() => handleSnapProbe(Math.max(0.45, config.halfSpacing * 0.45), 0)}
          className="rounded-full bg-white/75 px-2.5 py-1 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white hover:text-slate-950 active:scale-95 cursor-pointer"
        >
          连线上
        </button>
        <button
          type="button"
          onClick={() => handleSnapProbe(0, Number((config.halfSpacing / Math.SQRT2).toFixed(2)))}
          className="rounded-full bg-white/75 px-2.5 py-1 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white hover:text-slate-950 active:scale-95 cursor-pointer"
        >
          中垂线上
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (Tailwind opacity-0 avoids inline style conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={leftChargeRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          +Q
        </div>

        <div
          ref={rightChargeRef}
          className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0 ${
            config.mode === 'opposite' ? 'bg-blue-600/90' : 'bg-rose-600/90'
          }`}
        >
          {config.mode === 'opposite' ? '-Q' : '+Q'}
        </div>

        <div
          ref={probeBadgeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 tabular-nums opacity-0"
        >
          +q   E {telemetry.eMag.toFixed(1)} kN/C   φ {telemetry.phi >= 0 ? '+' : ''}
          {telemetry.phi.toFixed(1)} kV
        </div>

        <div
          ref={fieldVecRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          E
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Mode Segmented Glass Pill */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {(
                [
                  { id: 'opposite' as ChargeMode, label: '等量异种 (+Q, -Q)' },
                  { id: 'like' as ChargeMode, label: '等量同种 (+Q, +Q)' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => updateConfig({ mode: item.id })}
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
              onClick={() => updateConfig({ showPotential: !config.showPotential })}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showPotential
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <Layers className="hidden sm:block h-3.5 w-3.5" />
              电势曲面
            </button>

            <button
              type="button"
              onClick={() => updateConfig({ showFieldLines: !config.showFieldLines })}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showFieldLines
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <Waves className="hidden sm:block h-3.5 w-3.5" />
              电场线
            </button>

            <button
              type="button"
              onClick={() =>
                setActivePopover((prev) => (prev === 'notes' ? 'none' : 'notes'))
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
                setActivePopover((prev) => (prev === 'data' ? 'none' : 'data'))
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
                moduleId="dual-charge-field"
                moduleTitle="等量点电荷电场与电势"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <FieldAnalysisSheet
                config={config}
                telemetry={telemetry}
                onSnapProbe={handleSnapProbe}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Core Parameter Dock */}
      <BottomStageBar
        presets={DUAL_CHARGE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
