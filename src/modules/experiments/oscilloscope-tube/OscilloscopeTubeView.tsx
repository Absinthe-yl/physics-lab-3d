import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { buildOscilloscopeTelemetry, computeOscilloscopeBeam } from './physics';
import { OscilloscopeTubeScene } from './OscilloscopeTubeScene';
import {
  INITIAL_OSCILLOSCOPE_CONFIG,
  OSCILLOSCOPE_CAMERA_PRESETS,
  OscilloscopeConfig,
  OscilloscopeLabels,
  OscilloscopePresetId,
  OscilloscopeTelemetry,
} from './types';

interface OscilloscopeTubeViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_BEAM = computeOscilloscopeBeam(
  INITIAL_OSCILLOSCOPE_CONFIG.accelVoltageV,
  INITIAL_OSCILLOSCOPE_CONFIG.dcUyV,
  INITIAL_OSCILLOSCOPE_CONFIG.dcUxV
);
const INITIAL_TELEMETRY = buildOscilloscopeTelemetry(
  INITIAL_OSCILLOSCOPE_CONFIG,
  INITIAL_OSCILLOSCOPE_CONFIG.dcUyV,
  INITIAL_OSCILLOSCOPE_CONFIG.dcUxV,
  INITIAL_BEAM
);

export const OscilloscopeTubeView: React.FC<OscilloscopeTubeViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OscilloscopeTubeScene | null>(null);

  const gunRef = useRef<HTMLDivElement | null>(null);
  const yPlateRef = useRef<HTMLDivElement | null>(null);
  const xPlateRef = useRef<HTMLDivElement | null>(null);
  const spotRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<OscilloscopeConfig>(INITIAL_OSCILLOSCOPE_CONFIG);
  const [telemetry, setTelemetry] = useState<OscilloscopeTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<OscilloscopePresetId>('oblique');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new OscilloscopeTubeScene(container, INITIAL_OSCILLOSCOPE_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: OscilloscopeLabels) => {
        applyProjectedStyle(gunRef.current, labels.gun);
        applyProjectedStyle(yPlateRef.current, labels.yPlates);
        applyProjectedStyle(xPlateRef.current, labels.xPlates);
        applyProjectedStyle(spotRef.current, labels.screenSpot);
      },
      onSpotDrag: (dcUyV, dcUxV) => {
        setConfig((prev) => ({ ...prev, dcUyV, dcUxV }));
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

  const updateConfig = useCallback((patch: Partial<OscilloscopeConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_OSCILLOSCOPE_CONFIG);
    setActivePreset('oblique');
    sceneRef.current?.setCameraPreset('oblique');
  }, []);

  const togglePopover = (t: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === t ? 'none' : t));
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="h-full w-full" />

      {/* Top-Center DC / AC Mode Pill */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="pointer-events-none fixed inset-x-0 top-3 z-20 flex justify-center sm:top-5"
      >
        <div className="liquid-glass pointer-events-auto flex items-center gap-1 rounded-full p-1">
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'dc' })}
            className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition cursor-pointer ${
              config.mode === 'dc'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            直流偏转（拖光斑）
          </button>
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'ac' })}
            className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition cursor-pointer ${
              config.mode === 'ac'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            交流扫描（正弦波）
          </button>
        </div>
      </div>

      {/* Projected 3D Labels */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          ref={gunRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-slate-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          电子枪 U₁ = {telemetry.accelVoltageV} V
        </div>
        <div
          ref={yPlateRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-amber-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          Y 偏转板 Uy = {telemetry.uyV.toFixed(0)} V
        </div>
        <div
          ref={xPlateRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-blue-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          X 偏转板 Ux = {telemetry.uxV.toFixed(0)} V
        </div>
        <div
          ref={spotRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-emerald-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          光斑 ({telemetry.screenXCm.toFixed(1)}, {telemetry.screenYCm.toFixed(1)}) cm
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
          <Activity className="h-3.5 w-3.5" />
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
                <div className="text-[15px] font-semibold tracking-tight">示波管偏转数据</div>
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
                  <div className="text-[11px] text-slate-500">竖直偏转 y</div>
                  <div className="mt-0.5 text-[22px] font-semibold tabular-nums text-emerald-700">
                    {telemetry.screenYCm.toFixed(2)}
                    <span className="ml-1 text-[12px] font-normal text-slate-500">cm</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">水平偏转 x</div>
                  <div className="mt-0.5 text-[22px] font-semibold tabular-nums text-blue-700">
                    {telemetry.screenXCm.toFixed(2)}
                    <span className="ml-1 text-[12px] font-normal text-slate-500">cm</span>
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/[0.04] px-3 py-2.5 text-[11.5px] leading-relaxed text-slate-700">
                偏转量 Y = (Uy L / (2d U₁))(L/2 + D)，与电子比荷 e/m 无关；出射速度反向延长线恒过偏转极板中点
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
                    <span className="font-medium text-slate-600">加速电压 U₁</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {config.accelVoltageV} V
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={400}
                    max={1200}
                    step={50}
                    value={config.accelVoltageV}
                    onChange={(e) =>
                      updateConfig({ accelVoltageV: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {config.mode === 'dc' ? (
                  <>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-600">Y 偏转电压 Uy</span>
                        <span className="font-semibold tabular-nums text-amber-700">
                          {config.dcUyV} V
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={-120}
                        max={120}
                        step={5}
                        value={config.dcUyV}
                        onChange={(e) =>
                          updateConfig({ dcUyV: parseFloat(e.target.value) })
                        }
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-600">X 偏转电压 Ux</span>
                        <span className="font-semibold tabular-nums text-blue-700">
                          {config.dcUxV} V
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={-120}
                        max={120}
                        step={5}
                        value={config.dcUxV}
                        onChange={(e) =>
                          updateConfig({ dcUxV: parseFloat(e.target.value) })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-3">
                      <span className="font-medium text-slate-600">中点反向延长线</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateConfig({ showExtension: !config.showExtension })
                        }
                        className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                          config.showExtension
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-900/[0.07] text-slate-600'
                        }`}
                      >
                        {config.showExtension ? '显示' : '隐藏'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-600">正弦信号幅值 Um</span>
                        <span className="font-semibold tabular-nums text-amber-700">
                          {config.acAmpV} V
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={20}
                        max={120}
                        step={5}
                        value={config.acAmpV}
                        onChange={(e) =>
                          updateConfig({ acAmpV: parseFloat(e.target.value) })
                        }
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-600">屏内波形周期数</span>
                        <span className="font-semibold tabular-nums text-slate-900">
                          {config.acCycles} 个
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={1}
                        max={4}
                        step={1}
                        value={config.acCycles}
                        onChange={(e) =>
                          updateConfig({ acCycles: parseInt(e.target.value, 10) })
                        }
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="oscilloscope-tube"
              moduleTitle="示波管"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      <BottomStageBar
        presets={OSCILLOSCOPE_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={(id) => {
          setActivePreset(id as OscilloscopePresetId);
          sceneRef.current?.setCameraPreset(id as OscilloscopePresetId);
        }}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};
