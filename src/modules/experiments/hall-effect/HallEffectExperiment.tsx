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
import { solveHallEffect } from './physics';
import { HallEffectLabels, HallEffectScene } from './HallEffectScene';
import { AnalysisSheet } from './components/AnalysisSheet';
import { ParamsPopover } from './components/ParamsPopover';
import {
  CarrierType,
  HALL_CAMERA_PRESETS,
  HALL_MAX_B_T,
  HALL_MAX_I_A,
  HALL_MIN_B_T,
  HALL_MIN_I_A,
  HallCameraPresetId,
  HallEffectConfig,
  HallEffectTelemetry,
  INITIAL_HALL_CONFIG,
} from './types';

const INITIAL_TELEMETRY = solveHallEffect(INITIAL_HALL_CONFIG);

interface HallEffectExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const HallEffectExperiment: React.FC<HallEffectExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HallEffectScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders)
  const currentRef = useRef<HTMLDivElement | null>(null);
  const magneticRef = useRef<HTMLDivElement | null>(null);
  const frontFaceRef = useRef<HTMLDivElement | null>(null);
  const backFaceRef = useRef<HTMLDivElement | null>(null);
  const lorentzRef = useRef<HTMLDivElement | null>(null);
  const electricRef = useRef<HTMLDivElement | null>(null);
  const velocityRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<HallEffectConfig>(INITIAL_HALL_CONFIG);
  const [telemetry, setTelemetry] = useState<HallEffectTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<HallCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const updateConfig = useCallback((patch: Partial<HallEffectConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new HallEffectScene(container, INITIAL_HALL_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: HallEffectLabels) => {
        applyProjectedStyle(currentRef.current, labels.currentLabel);
        applyProjectedStyle(magneticRef.current, labels.magneticLabel);
        applyProjectedStyle(frontFaceRef.current, labels.frontFaceLabel);
        applyProjectedStyle(backFaceRef.current, labels.backFaceLabel);
        applyProjectedStyle(lorentzRef.current, labels.lorentzLabel);
        applyProjectedStyle(electricRef.current, labels.electricLabel);
        applyProjectedStyle(velocityRef.current, labels.velocityLabel);
      },
      onToggleForces: () => {
        setConfig((prev) => ({ ...prev, showForces: !prev.showForces }));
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
    const id = presetId as HallCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_HALL_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
    sceneRef.current?.replayBuildup();
  }, []);

  const handleReplayBuildup = useCallback(() => {
    sceneRef.current?.replayBuildup();
  }, []);

  // Sleek 2-slider iOS 26 Liquid Glass Quick Control Dock (B & I)
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-emerald-700">
          磁感应强度 B
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={HALL_MIN_B_T}
          max={HALL_MAX_B_T}
          step={0.05}
          value={config.magneticFieldT}
          onChange={(e) => updateConfig({ magneticFieldT: parseFloat(e.target.value) })}
          aria-label="磁感应强度"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.magneticFieldT.toFixed(2)} T
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-amber-700">电流 I</span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={HALL_MIN_I_A}
          max={HALL_MAX_I_A}
          step={0.1}
          value={config.currentA}
          onChange={(e) => updateConfig({ currentA: parseFloat(e.target.value) })}
          aria-label="电流强度"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.currentA.toFixed(1)} A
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
          ref={currentRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums opacity-0"
        >
          I {config.currentA.toFixed(1)} A →
        </div>

        <div
          ref={magneticRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums opacity-0"
        >
          B {config.magneticFieldT.toFixed(2)} T {config.magneticDir === 'down' ? '↓' : '↑'}
        </div>

        <div
          ref={frontFaceRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold opacity-0 ${
            telemetry.frontSign === '+'
              ? 'text-rose-700'
              : telemetry.frontSign === '-'
                ? 'text-blue-700'
                : 'text-slate-600'
          }`}
        >
          前面 M {telemetry.frontSign !== '0' ? `(${telemetry.frontSign})` : ''}
        </div>

        <div
          ref={backFaceRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold opacity-0 ${
            telemetry.backSign === '+'
              ? 'text-rose-700'
              : telemetry.backSign === '-'
                ? 'text-blue-700'
                : 'text-slate-600'
          }`}
        >
          后面 N {telemetry.backSign !== '0' ? `(${telemetry.backSign})` : ''}
        </div>

        <div
          ref={lorentzRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          F洛
        </div>

        <div
          ref={electricRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          F电
        </div>

        <div
          ref={velocityRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-500/92 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md opacity-0"
        >
          v
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Carrier Type Segmented Pill: Electron (-e) vs Positive Ion (+q) */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {([
                { id: 'electron' as CarrierType, label: '电子导电 (-e)' },
                { id: 'positive' as CarrierType, label: '正离子导电 (+q)' },
              ]).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => updateConfig({ carrierType: mode.id })}
                  className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                    config.carrierType === mode.id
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
                moduleId="hall-effect"
                moduleTitle="霍尔效应"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <AnalysisSheet
                config={config}
                telemetry={telemetry}
                onDemoPreset={updateConfig}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={updateConfig}
                onReplayBuildup={handleReplayBuildup}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Core Parameter Dock */}
      <BottomStageBar
        presets={HALL_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
