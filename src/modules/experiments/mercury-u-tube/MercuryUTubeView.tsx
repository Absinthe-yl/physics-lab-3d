import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Gauge,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { solveMercuryUTube } from './physics';
import { MercuryUTubeScene } from './MercuryUTubeScene';
import {
  INITIAL_MERCURY_UTUBE_CONFIG,
  MERCURY_UTUBE_CAMERA_PRESETS,
  MercuryUTubeConfig,
  MercuryUTubeLabels,
  MercuryUTubePresetId,
  MercuryUTubeTelemetry,
} from './types';

interface MercuryUTubeViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY = solveMercuryUTube(INITIAL_MERCURY_UTUBE_CONFIG);

export const MercuryUTubeView: React.FC<MercuryUTubeViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<MercuryUTubeScene | null>(null);

  const gasRef = useRef<HTMLDivElement | null>(null);
  const dhRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<MercuryUTubeConfig>(INITIAL_MERCURY_UTUBE_CONFIG);
  const [telemetry, setTelemetry] = useState<MercuryUTubeTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<MercuryUTubePresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new MercuryUTubeScene(container, INITIAL_MERCURY_UTUBE_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: MercuryUTubeLabels) => {
        applyProjectedStyle(gasRef.current, labels.gasChamber);
        applyProjectedStyle(dhRef.current, labels.deltaH);
        applyProjectedStyle(tiltRef.current, labels.tiltHandle);
      },
      onTiltDrag: (tiltDeg) => setConfig((prev) => ({ ...prev, tiltDeg })),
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

  const updateConfig = useCallback((patch: Partial<MercuryUTubeConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_MERCURY_UTUBE_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const togglePopover = (t: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === t ? 'none' : t));
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="h-full w-full" />

      {/* Projected 3D Labels */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          ref={gasRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          封闭气柱 L = {telemetry.gasLengthCm.toFixed(1)} cm p = {telemetry.gasPressureCmHg.toFixed(1)} cmHg
        </div>
        <div
          ref={dhRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          液面差 Δh = {telemetry.deltaHCm.toFixed(1)} cm
        </div>
        <div
          ref={tiltRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-slate-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          拖拽倾角 θ = {telemetry.tiltDeg.toFixed(0)}°
        </div>
      </div>

      {/* Top-Right Control Bar */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="fixed right-3 top-3 z-30 flex items-center gap-1.5 sm:right-6 sm:top-5"
      >
        <button
          type="button"
          onClick={() => togglePopover('data')}
          className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition cursor-pointer sm:h-10 ${
            activePopover === 'data'
              ? 'bg-slate-900 text-white shadow-md'
              : 'liquid-glass text-slate-700 hover:text-slate-950'
          }`}
        >
          <Gauge className="h-3.5 w-3.5" />
          数据
        </button>
        <button
          type="button"
          onClick={() => togglePopover('params')}
          className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition cursor-pointer sm:h-10 ${
            activePopover === 'params'
              ? 'bg-slate-900 text-white shadow-md'
              : 'liquid-glass text-slate-700 hover:text-slate-950'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          参数
        </button>
        <button
          type="button"
          onClick={() => togglePopover('notes')}
          className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition cursor-pointer sm:h-10 ${
            activePopover === 'notes'
              ? 'bg-slate-900 text-white shadow-md'
              : 'liquid-glass text-slate-700 hover:text-slate-950'
          }`}
        >
          <NotebookPen className="h-3.5 w-3.5" />
          笔记
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="重置"
          title="重置"
          className="liquid-glass flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:text-slate-950 active:scale-95 cursor-pointer sm:h-10 sm:w-10"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Floating Sheet */}
      {activePopover !== 'none' && (
        <div
          style={{ marginTop: 'env(safe-area-inset-top)' }}
          className="pointer-events-none fixed right-3 top-14 z-30 flex justify-end sm:right-6 sm:top-[68px]"
        >
          {activePopover === 'data' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[332px] rounded-[26px] p-4 text-slate-900 sm:w-[348px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">封闭气体平衡数据</div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">封闭气体压强 p</div>
                  <div className="mt-0.5 text-[21px] font-semibold tabular-nums text-slate-900">
                    {telemetry.gasPressureCmHg.toFixed(1)}
                    <span className="ml-1 text-[11px] font-normal text-slate-500">cmHg</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">封闭气柱长 L</div>
                  <div className="mt-0.5 text-[21px] font-semibold tabular-nums text-amber-700">
                    {telemetry.gasLengthCm.toFixed(1)}
                    <span className="ml-1 text-[11px] font-normal text-slate-500">cm</span>
                  </div>
                </div>
              </div>
              <div className="mb-3 space-y-1.5 rounded-2xl bg-white/65 p-3 text-[12px] ring-1 ring-white/85">
                <div className="flex justify-between">
                  <span className="text-slate-500">沿管液面差 Δh</span>
                  <span className="font-semibold tabular-nums">{telemetry.deltaHCm.toFixed(1)} cm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">竖直有效高差 Δh cosθ</span>
                  <span className="font-semibold tabular-nums text-rose-700">
                    {telemetry.effectiveDeltaHCm.toFixed(1)} cm
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">换算压强</span>
                  <span className="font-semibold tabular-nums">{telemetry.gasPressureKpa.toFixed(1)} kPa</span>
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11.5px] leading-relaxed text-slate-700">
                压强平衡 p = p₀ + ρg Δh cosθ；倾斜管身时竖直有效高差减小，封闭气体压强降低、气柱变长
              </div>
            </div>
          )}

          {activePopover === 'params' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[312px] rounded-[26px] p-4 text-slate-900 sm:p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">实验参数</div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-3.5 text-[12.5px]">
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">气体温度 T</span>
                    <span className="font-semibold tabular-nums text-amber-700">
                      {config.temperatureK} K
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={240}
                    max={420}
                    step={5}
                    value={config.temperatureK}
                    onChange={(e) =>
                      updateConfig({ temperatureK: parseFloat(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">右管注入水银量</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {config.addedHgCm >= 0 ? '+' : ''}
                      {config.addedHgCm} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={-10}
                    max={24}
                    step={1}
                    value={config.addedHgCm}
                    onChange={(e) =>
                      updateConfig({ addedHgCm: parseFloat(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">U 型管倾角 θ</span>
                    <span className="font-semibold tabular-nums text-rose-700">
                      {config.tiltDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0}
                    max={60}
                    step={1}
                    value={config.tiltDeg}
                    onChange={(e) =>
                      updateConfig({ tiltDeg: parseFloat(e.target.value) })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="mercury-u-tube"
              moduleTitle="U型管水银柱平衡"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      <BottomStageBar
        presets={MERCURY_UTUBE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={(id) => {
          setActivePreset(id as MercuryUTubePresetId);
          sceneRef.current?.setCameraPreset(id as MercuryUTubePresetId);
        }}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};
