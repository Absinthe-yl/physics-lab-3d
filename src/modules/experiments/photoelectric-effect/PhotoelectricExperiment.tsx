import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Lightbulb,
  LightbulbOff,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { solvePhotoelectric } from './physics';
import { PhotoelectricLabels, PhotoelectricScene } from './PhotoelectricScene';
import { AnalysisSheet } from './components/AnalysisSheet';
import { ParamsPopover } from './components/ParamsPopover';
import {
  getCathodeMetal,
  INITIAL_PHOTOELECTRIC_CONFIG,
  MAX_VOLTAGE_V,
  MAX_WAVELENGTH_NM,
  MIN_VOLTAGE_V,
  MIN_WAVELENGTH_NM,
  PHOTOELECTRIC_CAMERA_PRESETS,
  PhotoelectricCameraPresetId,
  PhotoelectricConfig,
  PhotoelectricTelemetry,
} from './types';

const INITIAL_TELEMETRY = solvePhotoelectric(INITIAL_PHOTOELECTRIC_CONFIG);

interface PhotoelectricExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const PhotoelectricExperiment: React.FC<PhotoelectricExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<PhotoelectricScene | null>(null);

  // 60fps imperative DOM pill refs
  const cathodeRef = useRef<HTMLDivElement | null>(null);
  const anodeRef = useRef<HTMLDivElement | null>(null);
  const lampRef = useRef<HTMLDivElement | null>(null);
  const rheostatRef = useRef<HTMLDivElement | null>(null);
  const ammeterRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<PhotoelectricConfig>(INITIAL_PHOTOELECTRIC_CONFIG);
  const [telemetry, setTelemetry] = useState<PhotoelectricTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<PhotoelectricCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const applyPatch = useCallback((patch: Partial<PhotoelectricConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new PhotoelectricScene(container, INITIAL_PHOTOELECTRIC_CONFIG, {
      onTelemetry: (nextTelemetry) => {
        setTelemetry(nextTelemetry);
      },
      onLabels: (labels: PhotoelectricLabels) => {
        applyProjectedStyle(cathodeRef.current, labels.cathodeK);
        applyProjectedStyle(anodeRef.current, labels.anodeA);
        applyProjectedStyle(lampRef.current, labels.lampLabel);
        applyProjectedStyle(rheostatRef.current, labels.rheostatLabel);
        applyProjectedStyle(ammeterRef.current, labels.ammeterLabel);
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
    const id = presetId as PhotoelectricCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_PHOTOELECTRIC_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const metal = getCathodeMetal(config.metalId);
  const signedVoltageStr = `${config.voltageV >= 0 ? '+' : ''}${config.voltageV.toFixed(2)} V`;

  // Sleek 2-slider iOS 26 Liquid Glass Quick Control Dock
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      {/* Wavelength lambda with live spectral color swatch */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15 shadow-xs transition-colors duration-150"
          style={{ backgroundColor: config.lampOn ? telemetry.spectralHex : '#94a3b8' }}
          title={telemetry.spectralBandLabel}
        />
        <span className="shrink-0 text-[12px] font-semibold text-slate-800">
          波长 λ
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={MIN_WAVELENGTH_NM}
          max={MAX_WAVELENGTH_NM}
          step={5}
          value={config.wavelengthNm}
          onChange={(e) => applyPatch({ wavelengthNm: parseFloat(e.target.value) })}
          aria-label="入射光波长"
        />
        <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.wavelengthNm} nm
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      {/* Accelerating / Reverse Voltage U */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className={`shrink-0 text-[12px] font-semibold ${
            config.voltageV < 0 ? 'text-rose-700' : 'text-emerald-700'
          }`}
        >
          电压 U
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={MIN_VOLTAGE_V}
          max={MAX_VOLTAGE_V}
          step={0.05}
          value={config.voltageV}
          onChange={(e) => applyPatch({ voltageV: parseFloat(e.target.value) })}
          aria-label="加速与反向电压"
        />
        <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {signedVoltageStr}
        </span>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (Tailwind opacity-0, zero style conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={cathodeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 opacity-0"
        >
          阴极 K ({metal.symbol})
        </div>

        <div
          ref={anodeRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 opacity-0"
        >
          阳极 A
        </div>

        <div
          ref={lampRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium text-slate-700 tabular-nums opacity-0"
        >
          {config.lampOn
            ? `${telemetry.spectralBandLabel} ${config.wavelengthNm} nm`
            : '光源关闭'}
        </div>

        <div
          ref={rheostatRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${
            config.voltageV < 0 ? 'text-rose-700' : 'text-emerald-700'
          }`}
        >
          U {signedVoltageStr}
        </div>

        <div
          ref={ammeterRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          I {telemetry.currentUa.toFixed(1)} μA
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => applyPatch({ lampOn: !config.lampOn })}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.lampOn
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              {config.lampOn ? (
                <Lightbulb className="hidden sm:block h-3.5 w-3.5" />
              ) : (
                <LightbulbOff className="hidden sm:block h-3.5 w-3.5" />
              )}
              {config.lampOn ? '光源开' : '光源关'}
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
                moduleId="photoelectric-effect"
                moduleTitle="光电效应实验"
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

      {/* Bottom Floating Camera Presets & 2-Slider Quick Dock */}
      <BottomStageBar
        presets={PHOTOELECTRIC_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
