import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Compass,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { clampConfig, solveParallelogram } from './physics';
import { ParallelogramForceScene, ParallelogramLabels } from './ParallelogramForceScene';
import { AnalysisSheet } from './components/AnalysisSheet';
import { ParamsPopover } from './components/ParamsPopover';
import {
  INITIAL_PARALLELOGRAM_CONFIG,
  MAX_RESULTANT_N,
  MIN_COMPONENT_N,
  MIN_RESULTANT_N,
  PARALLELOGRAM_CAMERA_PRESETS,
  ParallelogramCameraPresetId,
  ParallelogramConfig,
  ParallelogramMode,
  ParallelogramTelemetry,
} from './types';

const INITIAL_TELEMETRY = solveParallelogram(INITIAL_PARALLELOGRAM_CONFIG);

interface ParallelogramForceExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const ParallelogramForceExperiment: React.FC<ParallelogramForceExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ParallelogramForceScene | null>(null);

  // 60fps imperative DOM refs for 3D-tracked floating labels
  const pointPRef = useRef<HTMLDivElement | null>(null);
  const pointORef = useRef<HTMLDivElement | null>(null);
  const forceF1Ref = useRef<HTMLDivElement | null>(null);
  const forceF2Ref = useRef<HTMLDivElement | null>(null);
  const forceResRef = useRef<HTMLDivElement | null>(null);
  const forceSingleRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<ParallelogramConfig>(INITIAL_PARALLELOGRAM_CONFIG);
  const [telemetry, setTelemetry] = useState<ParallelogramTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<ParallelogramCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const applyPatch = useCallback((patch: Partial<ParallelogramConfig>) => {
    setConfig((prev) => clampConfig({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const sceneInstance = new ParallelogramForceScene(container, INITIAL_PARALLELOGRAM_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: ParallelogramLabels) => {
        applyProjectedStyle(pointPRef.current, labels.pointP);
        applyProjectedStyle(pointORef.current, labels.pointO);
        applyProjectedStyle(forceF1Ref.current, labels.forceF1);
        applyProjectedStyle(forceF2Ref.current, labels.forceF2);
        applyProjectedStyle(forceResRef.current, labels.forceResultant);
        applyProjectedStyle(forceSingleRef.current, labels.forceSingle);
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
    const id = presetId as ParallelogramCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleModeChange = useCallback((mode: ParallelogramMode) => {
    setConfig((prev) =>
      clampConfig({
        ...prev,
        mode,
        isPlaying: false,
        phiDeg: mode === 'rotate90' ? 0 : prev.phiDeg,
      })
    );
  }, []);

  const handleReset = useCallback(() => {
    setConfig((prev) => ({
      ...INITIAL_PARALLELOGRAM_CONFIG,
      mode: prev.mode,
    }));
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const handleTogglePlayRotate = useCallback(() => {
    setConfig((prev) => {
      const restarting = !prev.isPlaying && prev.phiDeg >= 89.5;
      return clampConfig({
        ...prev,
        phiDeg: restarting ? 0 : prev.phiDeg,
        isPlaying: !prev.isPlaying,
      });
    });
  }, []);

  // Center bottom quick control dock tailored to each mode
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      {config.mode === 'rotate90' ? (
        <>
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={handleTogglePlayRotate}
              aria-label={config.isPlaying ? '暂停旋转' : '播放旋转'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white transition hover:bg-slate-800 active:scale-95 cursor-pointer"
            >
              {config.isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
              )}
            </button>
            <span className="shrink-0 text-[12px] font-semibold text-blue-700">旋转角 φ</span>
            <input
              type="range"
              className="ios-slider min-w-0 flex-1 lg:w-36 lg:flex-none"
              min={0}
              max={90}
              step={0.5}
              value={config.phiDeg}
              onChange={(e) =>
                applyPatch({ phiDeg: parseFloat(e.target.value), isPlaying: false })
              }
              aria-label="旋转角 φ"
            />
            <span className="w-11 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
              {config.phiDeg.toFixed(1)}°
            </span>
          </div>

          <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

          <div className="flex shrink-0 items-center justify-between md:justify-start gap-3 text-[12px] tabular-nums">
            <span className="font-semibold text-rose-700">Fa {telemetry.f1N.toFixed(2)} N</span>
            <span className="font-medium text-blue-700">Fb {telemetry.f2N.toFixed(2)} N</span>
          </div>
        </>
      ) : config.mode === 'single' ? (
        <>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 text-[12px] font-semibold text-amber-700">单测力计 F&apos;</span>
            <input
              type="range"
              className="ios-slider min-w-0 flex-1 lg:w-36 lg:flex-none"
              min={MIN_RESULTANT_N}
              max={MAX_RESULTANT_N}
              step={0.1}
              value={config.resultantN}
              onChange={(e) => applyPatch({ resultantN: parseFloat(e.target.value) })}
              aria-label="单测力计拉力"
            />
            <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
              {config.resultantN.toFixed(2)} N
            </span>
          </div>

          <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

          <div className="flex shrink-0 items-center justify-between md:justify-start gap-2 text-[12px] tabular-nums">
            <span className="font-semibold text-emerald-700">
              F&apos; = F合 = {telemetry.fResultantN.toFixed(2)} N
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 text-[12px] font-semibold text-emerald-700">合力 F合</span>
            <input
              type="range"
              className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
              min={MIN_RESULTANT_N}
              max={MAX_RESULTANT_N}
              step={0.1}
              value={config.resultantN}
              onChange={(e) => applyPatch({ resultantN: parseFloat(e.target.value) })}
              aria-label="等效合力"
            />
            <span className="w-13 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
              {config.resultantN.toFixed(2)} N
            </span>
          </div>

          <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 text-[12px] font-semibold text-blue-700">b 示数 F₂</span>
            <input
              type="range"
              className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
              min={MIN_COMPONENT_N}
              max={4.2}
              step={0.05}
              value={config.f2MagN}
              onChange={(e) => applyPatch({ f2MagN: parseFloat(e.target.value) })}
              aria-label="测力计 b 示数"
            />
            <span className="w-13 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
              {config.f2MagN.toFixed(2)} N
            </span>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={pointPRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0"
        >
          P 固定点
        </div>
        <div
          ref={pointORef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-emerald-700 opacity-0"
        >
          O 结点
        </div>
        <div
          ref={forceF1Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F₁ {telemetry.f1N.toFixed(2)} N
        </div>
        <div
          ref={forceF2Ref}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-blue-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F₂ {telemetry.f2N.toFixed(2)} N
        </div>
        <div
          ref={forceResRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F合 {telemetry.fResultantN.toFixed(2)} N
        </div>
        <div
          ref={forceSingleRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-amber-600/92 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          F&apos; {telemetry.fResultantN.toFixed(2)} N
        </div>
      </div>

      {/* Mobile + Desktop Top-Right Floating Glass Controls */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* 3-Mode Segmented Glass Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {([
              { id: 'dual' as ParallelogramMode, label: '双测力计' },
              { id: 'single' as ParallelogramMode, label: '等效替代' },
              { id: 'rotate90' as ParallelogramMode, label: '旋转 90°' },
            ]).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleModeChange(item.id)}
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
            onClick={() => applyPatch({ showVectors: !config.showVectors })}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              config.showVectors
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <Compass className="hidden sm:block h-3.5 w-3.5" />
            图示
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
              moduleId="parallelogram-force-law"
              moduleTitle="验证力的平行四边形定则"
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

      {/* Bottom Floating Camera Presets & Core Control Dock */}
      <BottomStageBar
        presets={PARALLELOGRAM_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
