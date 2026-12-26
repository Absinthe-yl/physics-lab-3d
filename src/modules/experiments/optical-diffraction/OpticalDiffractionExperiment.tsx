import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, NotebookPen, RotateCcw, Sun } from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { DataSheet } from './components/DataSheet';
import {
  clampApertureMm,
  clampScreenDistanceM,
  clampWavelengthNm,
  solveOpticalDiffraction,
} from './physics';
import {
  OpticalDiffractionLabels,
  OpticalDiffractionScene,
} from './OpticalDiffractionScene';
import {
  APERTURE_RANGES,
  DIFFRACTION_CAMERA_PRESETS,
  DiffractionCameraPresetId,
  DiffractionMode,
  INITIAL_OPTICAL_DIFFRACTION_CONFIG,
  OpticalDiffractionConfig,
  OpticalDiffractionTelemetry,
  WAVELENGTH_MAX_NM,
  WAVELENGTH_MIN_NM,
} from './types';

const INITIAL_TELEMETRY = solveOpticalDiffraction(INITIAL_OPTICAL_DIFFRACTION_CONFIG);

interface OpticalDiffractionExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const OpticalDiffractionExperiment: React.FC<OpticalDiffractionExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OpticalDiffractionScene | null>(null);

  // 60fps imperative DOM pill refs (zero React re-renders during drag/orbit)
  const laserLabelRef = useRef<HTMLDivElement | null>(null);
  const carriageLabelRef = useRef<HTMLDivElement | null>(null);
  const screenLabelRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<OpticalDiffractionConfig>(
    INITIAL_OPTICAL_DIFFRACTION_CONFIG
  );
  const [telemetry, setTelemetry] = useState<OpticalDiffractionTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<DiffractionCameraPresetId>('oblique');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data'>('none');

  const applyPatch = useCallback((patch: Partial<OpticalDiffractionConfig>) => {
    setConfig((prev) => {
      const nextMode = patch.mode ?? prev.mode;
      const modeChanged = patch.mode !== undefined && patch.mode !== prev.mode;
      const rawAperture =
        patch.apertureMm !== undefined
          ? patch.apertureMm
          : modeChanged
            ? APERTURE_RANGES[nextMode].defaultMm
            : prev.apertureMm;

      return {
        ...prev,
        ...patch,
        mode: nextMode,
        wavelengthNm: clampWavelengthNm(patch.wavelengthNm ?? prev.wavelengthNm),
        apertureMm: clampApertureMm(rawAperture, nextMode),
        screenDistanceM: clampScreenDistanceM(
          patch.screenDistanceM ?? prev.screenDistanceM
        ),
      };
    });
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new OpticalDiffractionScene(
      container,
      INITIAL_OPTICAL_DIFFRACTION_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: OpticalDiffractionLabels) => {
          applyProjectedStyle(laserLabelRef.current, labels.laserLabel);
          applyProjectedStyle(carriageLabelRef.current, labels.carriageLabel);
          applyProjectedStyle(screenLabelRef.current, labels.screenLabel);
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
    const id = presetId as DiffractionCameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_OPTICAL_DIFFRACTION_CONFIG);
    setActivePreset('oblique');
    sceneRef.current?.setCameraPreset('oblique');
  }, []);

  const apertureRange = APERTURE_RANGES[config.mode];
  const carriageShortTitle =
    config.mode === 'slit' ? '单缝' : config.mode === 'pinhole' ? '圆孔' : '圆盘';

  const screenMetricText =
    config.mode === 'slit'
      ? `Δx₀ ${telemetry.centralFringeWidthMm.toFixed(2)} mm`
      : config.mode === 'pinhole'
        ? `r₁ ${telemetry.airyRadiusMm.toFixed(2)} mm`
        : '泊松亮斑';

  // Sleek 2-slider iOS 26 Liquid Glass Quick Control Dock (波长 λ & 缝/孔/盘宽 d)
  const controlDock = (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      {/* Wavelength lambda */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className="shrink-0 text-[12px] font-semibold"
          style={{ color: telemetry.spectralHex }}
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
          onChange={(e) => applyPatch({ wavelengthNm: parseFloat(e.target.value) })}
          aria-label="波长"
        />
        <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.wavelengthNm} nm
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      {/* Slit / Pinhole / Disc size d */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-slate-700">
          {apertureRange.label}
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={apertureRange.minMm}
          max={apertureRange.maxMm}
          step={apertureRange.stepMm}
          value={config.apertureMm}
          onChange={(e) => applyPatch({ apertureMm: parseFloat(e.target.value) })}
          aria-label={apertureRange.label}
        />
        <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.apertureMm.toFixed(2)} mm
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
        <div
          ref={laserLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium text-slate-700 tabular-nums opacity-0 ${
            activePreset === 'screen' ? 'hidden' : ''
          }`}
        >
          {telemetry.spectralName} {config.wavelengthNm} nm
        </div>

        <div
          ref={carriageLabelRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums opacity-0 ${
            activePreset === 'screen' ? 'hidden' : ''
          }`}
        >
          {carriageShortTitle} {config.apertureMm.toFixed(2)} mm  L {config.screenDistanceM.toFixed(2)} m
        </div>

        <div
          ref={screenLabelRef}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-900/86 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md tabular-nums opacity-0"
        >
          {screenMetricText}
        </div>
      </div>

      {/* Minimal Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      {!focusMode && (
        <div
          className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-20 flex flex-col items-end gap-2.5"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Three-Mode Diffraction Segmented Pill */}
            <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
              {(
                [
                  { id: 'slit' as DiffractionMode, label: '单缝衍射' },
                  { id: 'pinhole' as DiffractionMode, label: '圆孔衍射' },
                  { id: 'disc' as DiffractionMode, label: '圆盘泊松亮斑' },
                ]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => applyPatch({ mode: m.id })}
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
                moduleId="optical-diffraction"
                moduleTitle="单缝圆孔衍射与泊松亮斑"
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
        presets={DIFFRACTION_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
