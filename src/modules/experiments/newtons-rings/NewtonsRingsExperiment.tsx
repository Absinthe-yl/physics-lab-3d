import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, NotebookPen, RotateCcw, Sun } from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { DataSheet } from './components/DataSheet';
import {
  clampAirGapNm,
  clampCurvatureM,
  clampWavelengthNm,
  solveNewtonsRings,
} from './physics';
import { NewtonsRingsLabels, NewtonsRingsScene } from './NewtonsRingsScene';
import {
  CURVATURE_MAX_M,
  CURVATURE_MIN_M,
  INITIAL_NEWTONS_RINGS_CONFIG,
  LightMode,
  NEWTONS_RINGS_CAMERA_PRESETS,
  NewtonsRingsCameraPresetId,
  NewtonsRingsConfig,
  NewtonsRingsTelemetry,
  WAVELENGTH_MAX_NM,
  WAVELENGTH_MIN_NM,
} from './types';

const INITIAL_TELEMETRY = solveNewtonsRings(INITIAL_NEWTONS_RINGS_CONFIG);

interface NewtonsRingsExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const NewtonsRingsExperiment: React.FC<NewtonsRingsExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<NewtonsRingsScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit)
  const lensLabelRef = useRef<HTMLDivElement | null>(null);
  const splitterLabelRef = useRef<HTMLDivElement | null>(null);
  const lampLabelRef = useRef<HTMLDivElement | null>(null);
  const ringLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<NewtonsRingsConfig>(INITIAL_NEWTONS_RINGS_CONFIG);
  const [telemetry, setTelemetry] = useState<NewtonsRingsTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<NewtonsRingsCameraPresetId>('oblique');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data'>('none');

  const applyPatch = useCallback((patch: Partial<NewtonsRingsConfig>) => {
    setConfig((prev) => {
      const merged = { ...prev, ...patch };
      return {
        ...merged,
        wavelengthNm: clampWavelengthNm(merged.wavelengthNm),
        curvatureRadiusM: clampCurvatureM(merged.curvatureRadiusM),
        airGapNm: clampAirGapNm(merged.airGapNm),
      };
    });
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new NewtonsRingsScene(container, INITIAL_NEWTONS_RINGS_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: NewtonsRingsLabels) => {
        applyProjectedStyle(lensLabelRef.current, labels.lensLabel);
        applyProjectedStyle(splitterLabelRef.current, labels.splitterLabel);
        applyProjectedStyle(lampLabelRef.current, labels.lampLabel);
        applyProjectedStyle(ringLabelRef.current, labels.ringLabel);
      },
      onConfigDrag: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
    });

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
    const id = presetId as NewtonsRingsCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_NEWTONS_RINGS_CONFIG);
    setActivePreset('oblique');
    sceneRef.current?.setCameraPreset('oblique');
  }, []);

  const isWhite = config.lightMode === 'white';

  // Sleek 2-slider iOS 26 Liquid Glass Quick Control Dock (波长 λ & 曲率半径 R)
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      {/* Wavelength lambda */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className="shrink-0 text-[12px] font-semibold"
          style={{ color: isWhite ? '#475569' : telemetry.spectralHex }}
        >
          波长 λ
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={WAVELENGTH_MIN_NM}
          max={WAVELENGTH_MAX_NM}
          step={1}
          value={config.wavelengthNm}
          onChange={(e) =>
            applyPatch({
              wavelengthNm: parseFloat(e.target.value),
              lightMode: 'monochromatic',
            })
          }
          aria-label="波长"
        />
        <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {isWhite ? '白光' : `${config.wavelengthNm} nm`}
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      {/* Curvature radius R */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-slate-700">
          曲率半径 R
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={CURVATURE_MIN_M}
          max={CURVATURE_MAX_M}
          step={0.05}
          value={config.curvatureRadiusM}
          onChange={(e) => applyPatch({ curvatureRadiusM: parseFloat(e.target.value) })}
          aria-label="曲率半径"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.curvatureRadiusM.toFixed(2)} m
        </span>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (Tailwind opacity-0 avoids React inline style conflict) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        <div
          ref={lensLabelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0"
        >
          空气膜 e₀ {config.airGapNm} nm
        </div>

        <div
          ref={splitterLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium text-slate-700 opacity-0 ${
            activePreset === 'top' ? 'hidden' : ''
          }`}
        >
          45° 半反半透镜
        </div>

        <div
          ref={lampLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium text-slate-700 tabular-nums opacity-0 ${
            activePreset === 'top' ? 'hidden' : ''
          }`}
        >
          {isWhite ? '白光光源' : `${telemetry.spectralName} ${config.wavelengthNm} nm`}
        </div>

        <div
          ref={ringLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/86 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          r₁ {telemetry.darkRadiiMm[0].toFixed(2)} mm
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Monochromatic vs White-Light Segmented Pill */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {(
                [
                  { id: 'monochromatic' as LightMode, label: '单色光' },
                  { id: 'white' as LightMode, label: '白光' },
                ]
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => applyPatch({ lightMode: mode.id })}
                  className={`rounded-full px-2.5 sm:px-3 py-1 transition cursor-pointer ${
                    config.lightMode === mode.id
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
              onClick={() => applyPatch({ showRays: !config.showRays })}
              className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
                config.showRays
                  ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                  : 'liquid-glass text-slate-700 hover:text-slate-950'
              }`}
            >
              <Sun className="hidden sm:block h-3.5 w-3.5" />
              光路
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
                moduleId="newtons-rings"
                moduleTitle="牛顿环与薄膜干涉"
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}

          {activePopover === 'data' && (
            <div className="flex w-full justify-center sm:justify-end">
              <DataSheet
                config={config}
                telemetry={telemetry}
                onChange={applyPatch}
                onClose={() => setActivePopover('none')}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Camera Presets & 2-Slider Quick Dock */}
      <BottomStageBar
        presets={NEWTONS_RINGS_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
