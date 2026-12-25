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
import { clampConfig, solveDynamicEquilibrium } from './physics';
import { DynamicEqLabels, DynamicEquilibriumScene } from './DynamicEquilibriumScene';
import { AnalysisSheet } from './components/AnalysisSheet';
import { ParamsPopover } from './components/ParamsPopover';
import {
  CIRCLE_MAX_PHI,
  CIRCLE_MIN_PHI,
  DYNAMIC_EQ_CAMERA_PRESETS,
  DynamicEqCameraPresetId,
  DynamicEqConfig,
  DynamicEqMode,
  DynamicEqTelemetry,
  INITIAL_DYNAMIC_EQ_CONFIG,
  TRIANGLE_MAX_THETA,
  TRIANGLE_MIN_THETA,
} from './types';

const INITIAL_TELEMETRY = solveDynamicEquilibrium(INITIAL_DYNAMIC_EQ_CONFIG);

interface DynamicEquilibriumExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const DynamicEquilibriumExperiment: React.FC<DynamicEquilibriumExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DynamicEquilibriumScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit)
  const pulleyORef = useRef<HTMLDivElement | null>(null);
  const centerCRef = useRef<HTMLDivElement | null>(null);
  const forceNRef = useRef<HTMLDivElement | null>(null);
  const forceTRef = useRef<HTMLDivElement | null>(null);
  const forceGRef = useRef<HTMLDivElement | null>(null);
  const anchorMRef = useRef<HTMLDivElement | null>(null);
  const anchorNRef = useRef<HTMLDivElement | null>(null);
  const forceF1Ref = useRef<HTMLDivElement | null>(null);
  const forceF2Ref = useRef<HTMLDivElement | null>(null);
  const forceGCircleRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<DynamicEqConfig>(INITIAL_DYNAMIC_EQ_CONFIG);
  const [telemetry, setTelemetry] = useState<DynamicEqTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<DynamicEqCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const applyPatch = useCallback((patch: Partial<DynamicEqConfig>) => {
    setConfig((prev) => clampConfig({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const sceneInstance = new DynamicEquilibriumScene(container, INITIAL_DYNAMIC_EQ_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: DynamicEqLabels) => {
        applyProjectedStyle(pulleyORef.current, labels.pulleyO);
        applyProjectedStyle(centerCRef.current, labels.centerC);
        applyProjectedStyle(forceNRef.current, labels.forceN);
        applyProjectedStyle(forceTRef.current, labels.forceT);
        applyProjectedStyle(forceGRef.current, labels.forceG);
        applyProjectedStyle(anchorMRef.current, labels.anchorM);
        applyProjectedStyle(anchorNRef.current, labels.anchorN);
        applyProjectedStyle(forceF1Ref.current, labels.forceF1);
        applyProjectedStyle(forceF2Ref.current, labels.forceF2);
        applyProjectedStyle(forceGCircleRef.current, labels.forceGCircle);
      },
      onConfigDrag: (patch) => {
        setConfig((prev) => clampConfig({ ...prev, ...patch }));
      },
    });

    sceneRef.current = sceneInstance;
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
    const id = presetId as DynamicEqCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig((prev) => ({ ...INITIAL_DYNAMIC_EQ_CONFIG, mode: prev.mode }));
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const isTriangle = config.mode === 'triangle';
  const maxPhi = Math.min(CIRCLE_MAX_PHI, config.alphaDeg - 8);

  // Sleek 1-row iOS 26 Liquid Glass Quick Control Dock
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      {isTriangle ? (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 text-[12px] font-semibold text-blue-700">球体位置 θ</span>
          <input
            type="range"
            className="ios-slider min-w-0 flex-1 lg:w-32 lg:flex-none"
            min={TRIANGLE_MIN_THETA}
            max={TRIANGLE_MAX_THETA}
            step={0.5}
            value={config.thetaDeg}
            onChange={(e) => applyPatch({ thetaDeg: parseFloat(e.target.value) })}
            aria-label="球体位置 θ"
          />
          <span className="w-11 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
            {config.thetaDeg.toFixed(1)}°
          </span>
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 text-[12px] font-semibold text-blue-700">旋转角 φ</span>
          <input
            type="range"
            className="ios-slider min-w-0 flex-1 lg:w-32 lg:flex-none"
            min={CIRCLE_MIN_PHI}
            max={maxPhi}
            step={0.5}
            value={config.phiDeg}
            onChange={(e) => applyPatch({ phiDeg: parseFloat(e.target.value) })}
            aria-label="旋转角 φ"
          />
          <span className="w-11 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
            {config.phiDeg.toFixed(1)}°
          </span>
        </div>
      )}

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-slate-700">质量 m</span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={0.5}
          max={4.0}
          step={0.1}
          value={config.massKg}
          onChange={(e) => applyPatch({ massKg: parseFloat(e.target.value) })}
          aria-label="小球质量"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.massKg.toFixed(1)} kg
        </span>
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
        {/* Mode 1: Similar Triangles */}
        <div
          ref={pulleyORef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums opacity-0"
        >
          O 滑轮
        </div>
        <div
          ref={centerCRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-slate-700 opacity-0"
        >
          C 球心
        </div>
        <div
          ref={forceNRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          N {telemetry.triangle.supportN.toFixed(1)} N
        </div>
        <div
          ref={forceTRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          T {telemetry.triangle.tensionT.toFixed(1)} N
        </div>
        <div
          ref={forceGRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg {telemetry.triangle.weightN.toFixed(1)} N
        </div>

        {/* Mode 2: Dynamic Circle */}
        <div
          ref={anchorMRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0"
        >
          M
        </div>
        <div
          ref={anchorNRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-blue-700 opacity-0"
        >
          N
        </div>
        <div
          ref={forceF1Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F₁ {telemetry.circle.f1N.toFixed(1)} N
        </div>
        <div
          ref={forceF2Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F₂ {telemetry.circle.f2N.toFixed(1)} N
        </div>
        <div
          ref={forceGCircleRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          mg {telemetry.circle.weightN.toFixed(1)} N
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Similar Triangle vs Dynamic Circle Segmented Glass Pill */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {([
                { id: 'triangle' as DynamicEqMode, label: '相似三角形' },
                { id: 'circle' as DynamicEqMode, label: '动态圆' },
              ]).map((item) => (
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
              onClick={() => setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))}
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
              onClick={() => applyPatch({ showForces: !config.showForces })}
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
              onClick={() => setActivePopover((p) => (p === 'data' ? 'none' : 'data'))}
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
              onClick={() => setActivePopover((p) => (p === 'params' ? 'none' : 'params'))}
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
                moduleId="dynamic-equilibrium"
                moduleTitle="动态平衡（相似三角形与动态圆）"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <AnalysisSheet
                config={config}
                telemetry={telemetry}
                onDemoPreset={applyPatch}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'params' && (
            <div className="flex w-full justify-center sm:justify-end">
              <ParamsPopover
                config={config}
                onChange={applyPatch}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & Core Parameter Dock */}
      <BottomStageBar
        presets={DYNAMIC_EQ_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
