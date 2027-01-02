import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { buildPrismTelemetry, tracePrismRays } from './physics';
import { PrismDispersionScene } from './PrismDispersionScene';
import {
  INITIAL_PRISM_CONFIG,
  PRISM_CAMERA_PRESETS,
  PrismDispersionConfig,
  PrismDispersionLabels,
  PrismDispersionTelemetry,
  PrismMode,
  PrismPresetId,
} from './types';

interface PrismDispersionViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY = buildPrismTelemetry(
  INITIAL_PRISM_CONFIG,
  tracePrismRays(INITIAL_PRISM_CONFIG)
);

export const PrismDispersionView: React.FC<PrismDispersionViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<PrismDispersionScene | null>(null);

  const emitterRef = useRef<HTMLDivElement | null>(null);
  const entryRef = useRef<HTMLDivElement | null>(null);
  const specRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<PrismDispersionConfig>(INITIAL_PRISM_CONFIG);
  const [telemetry, setTelemetry] = useState<PrismDispersionTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<PrismPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new PrismDispersionScene(container, INITIAL_PRISM_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: PrismDispersionLabels) => {
        applyProjectedStyle(emitterRef.current, labels.emitter);
        applyProjectedStyle(entryRef.current, labels.entry);
        applyProjectedStyle(specRef.current, labels.spectrum);
      },
      onIncidenceDrag: (incidenceDeg) =>
        setConfig((prev) => ({ ...prev, incidenceDeg })),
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

  const updateConfig = useCallback((patch: Partial<PrismDispersionConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectMode = useCallback((mode: PrismMode) => {
    setConfig((prev) => ({
      ...prev,
      mode,
      incidenceDeg: mode === 'dispersion' ? 48 : 0,
    }));
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_PRISM_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const togglePopover = (t: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === t ? 'none' : t));
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="h-full w-full" />

      {/* Top-Center 3-Mode Pill */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center xl:top-5"
      >
        <div className="liquid-glass pointer-events-auto flex items-center gap-0.5 rounded-full p-1">
          {([
            ['dispersion', '白光色散'],
            ['tir90', '90° 全反射'],
            ['tir180', '180° 倒像尾灯'],
          ] as Array<[PrismMode, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectMode(id)}
              className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
                config.mode === id
                  ? 'liquid-glass-active text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Projected 3D Labels */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          ref={emitterRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          拖拽光源 入射角 i = {telemetry.incidenceDeg.toFixed(0)}°
        </div>
        <div
          ref={entryRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-blue-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          临界角 C红 = {telemetry.redCriticalDeg.toFixed(1)}°
        </div>
        <div
          ref={specRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          {config.mode === 'dispersion'
            ? telemetry.anyTIR
              ? '紫光先发生全反射'
              : `七色光谱 色散角 ${telemetry.angularSpreadDeg.toFixed(1)}°`
            : config.mode === 'tir90'
              ? telemetry.anyTIR
                ? '45° 斜面全反射 偏转 90°'
                : '透射出射'
              : telemetry.anyTIR
                ? '两次 45° 全反射 180° 原路返回'
                : '未满足全反射'}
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
          <Sparkles className="h-3.5 w-3.5" />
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
            <div className="liquid-glass-sheet pointer-events-auto w-[340px] rounded-[26px] p-4 text-slate-900 sm:w-[356px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">折射、光速与临界角对比</div>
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
                  <div className="text-[11px] text-slate-500">红光玻璃中光速 v红</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-rose-600">
                    {telemetry.redSpeed108.toFixed(2)}
                    <span className="ml-1 text-[10.5px] font-normal text-slate-500">×10⁸ m/s</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">紫光玻璃中光速 v紫</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-violet-700">
                    {telemetry.violetSpeed108.toFixed(2)}
                    <span className="ml-1 text-[10.5px] font-normal text-slate-500">×10⁸ m/s</span>
                  </div>
                </div>
              </div>
              <div className="mb-3 space-y-1.5 rounded-2xl bg-white/65 p-3 text-[12px] ring-1 ring-white/85">
                <div className="flex justify-between">
                  <span className="text-slate-500">折射率 n红 / n紫</span>
                  <span className="font-semibold tabular-nums">
                    {telemetry.redN.toFixed(2)} / {telemetry.violetN.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">偏折角 δ红 / δ紫</span>
                  <span className="font-semibold tabular-nums">
                    {telemetry.redDeviationDeg !== null ? `${telemetry.redDeviationDeg.toFixed(1)}°` : '全反射'} /{' '}
                    {telemetry.violetDeviationDeg !== null ? `${telemetry.violetDeviationDeg.toFixed(1)}°` : '全反射'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">全反射临界角 C红 / C紫</span>
                  <span className="font-semibold tabular-nums">
                    {telemetry.redCriticalDeg.toFixed(1)}° / {telemetry.violetCriticalDeg.toFixed(1)}°
                  </span>
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11.5px] leading-relaxed text-slate-700">
                红光 n 小 ⇒ v = c/n 大、C = arcsin(1/n) 大、偏折最小；紫光 n 大 ⇒ 速度最慢、偏折最大、最先全反射
              </div>
            </div>
          )}

          {activePopover === 'params' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[316px] rounded-[26px] p-4 text-slate-900 sm:p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">物理变量控制</div>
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
                {config.mode === 'dispersion' && (
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">棱镜顶角 A</span>
                      <span className="font-semibold tabular-nums text-blue-700">{config.apexDeg}°</span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={45}
                      max={75}
                      step={1}
                      value={config.apexDeg}
                      onChange={(e) => updateConfig({ apexDeg: parseFloat(e.target.value) })}
                    />
                  </div>
                )}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">入射角 i</span>
                    <span className="font-semibold tabular-nums text-rose-700">{config.incidenceDeg}°</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={config.mode === 'dispersion' ? 22 : -18}
                    max={config.mode === 'dispersion' ? 74 : 18}
                    step={1}
                    value={config.incidenceDeg}
                    onChange={(e) => updateConfig({ incidenceDeg: parseFloat(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">玻璃基准折射率 n</span>
                    <span className="font-semibold tabular-nums">{config.baseIndex.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={1.45}
                    max={1.7}
                    step={0.01}
                    value={config.baseIndex}
                    onChange={(e) => updateConfig({ baseIndex: parseFloat(e.target.value) })}
                  />
                </div>
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="prism-dispersion"
              moduleTitle="三棱镜折射与色散"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      <BottomStageBar
        presets={PRISM_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={(id) => {
          setActivePreset(id as PrismPresetId);
          sceneRef.current?.setCameraPreset(id as PrismPresetId);
        }}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};
