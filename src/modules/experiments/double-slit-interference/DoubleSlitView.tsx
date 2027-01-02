import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  NotebookPen,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { evaluateDoubleSlit } from './physics';
import { DoubleSlitScene } from './DoubleSlitScene';
import {
  DOUBLE_SLIT_CAMERA_PRESETS,
  DoubleSlitConfig,
  DoubleSlitLabels,
  DoubleSlitPresetId,
  DoubleSlitTelemetry,
  INITIAL_DOUBLE_SLIT_CONFIG,
  LightColorPreset,
} from './types';

interface DoubleSlitViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY = evaluateDoubleSlit(INITIAL_DOUBLE_SLIT_CONFIG);

const COLOR_PRESETS: Array<{ id: LightColorPreset; label: string; nm: number }> = [
  { id: 'red', label: '红光', nm: 650 },
  { id: 'green', label: '绿光', nm: 532 },
  { id: 'violet', label: '蓝紫光', nm: 450 },
  { id: 'white', label: '白光', nm: 550 },
];

export const DoubleSlitView: React.FC<DoubleSlitViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DoubleSlitScene | null>(null);

  const slitRef = useRef<HTMLDivElement | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);
  const distRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<DoubleSlitConfig>(INITIAL_DOUBLE_SLIT_CONFIG);
  const [telemetry, setTelemetry] = useState<DoubleSlitTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<DoubleSlitPresetId>('oblique');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  // Interactive lab measurement record: x1 (1st bright fringe) & x6 (6th bright fringe)
  const [recordedX1, setRecordedX1] = useState<number | null>(0);
  const [recordedX6, setRecordedX6] = useState<number | null>(null);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new DoubleSlitScene(container, INITIAL_DOUBLE_SLIT_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: DoubleSlitLabels) => {
        applyProjectedStyle(slitRef.current, labels.slit);
        applyProjectedStyle(screenRef.current, labels.screen);
        applyProjectedStyle(distRef.current, labels.distance);
      },
      onScreenDistDrag: (screenDistM) =>
        setConfig((prev) => ({ ...prev, screenDistM })),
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

  const updateConfig = useCallback((patch: Partial<DoubleSlitConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_DOUBLE_SLIT_CONFIG);
    setRecordedX1(0);
    setRecordedX6(null);
    setActivePreset('oblique');
    sceneRef.current?.setCameraPreset('oblique');
  }, []);

  const togglePopover = (t: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === t ? 'none' : t));
  };

  const measuredDxMm =
    recordedX1 !== null && recordedX6 !== null
      ? Math.abs(recordedX6 - recordedX1) / 5
      : null;
  const measuredLambdaNm =
    measuredDxMm !== null
      ? (config.slitSepMm / config.screenDistM) * measuredDxMm * 1000
      : null;

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="h-full w-full" />

      {/* Top-Center Light Color Filter Pill */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center xl:top-5"
      >
        <div className="liquid-glass pointer-events-auto flex items-center gap-0.5 rounded-full p-1">
          {COLOR_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => updateConfig({ lightPreset: p.id, wavelengthNm: p.nm })}
              className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
                config.lightPreset === p.id
                  ? 'liquid-glass-active text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p.label}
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
          ref={slitRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-slate-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          双缝 d = {telemetry.slitSepMm.toFixed(2)} mm {telemetry.slitMisalignDeg > 0 ? `偏转 ${telemetry.slitMisalignDeg}°` : '平行对准'}
        </div>
        <div
          ref={screenRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          {telemetry.fringeContrast < 0.3
            ? '单双缝不平行 条纹模糊消失'
            : `拖拽光屏 Δx = ${telemetry.fringeSpacingMm.toFixed(2)} mm`}
        </div>
        <div
          ref={distRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-blue-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          缝屏距 L = {telemetry.screenDistM.toFixed(2)} m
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
          <Ruler className="h-3.5 w-3.5" />
          测量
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
            <div className="liquid-glass-sheet pointer-events-auto w-[344px] rounded-[26px] p-4 text-slate-900 sm:w-[360px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">测量头分划板读数</div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Interactive Reticle Handwheel Slider */}
              <div className="mb-3 rounded-2xl bg-white/80 p-3 ring-1 ring-white/90">
                <div className="mb-1 flex justify-between text-[12px]">
                  <span className="font-medium text-slate-600">手轮调节分划板准星 x</span>
                  <span className="font-semibold tabular-nums text-amber-700">
                    {config.reticleXMm.toFixed(2)} mm
                  </span>
                </div>
                <input
                  type="range"
                  className="ios-slider w-full"
                  min={-12}
                  max={12}
                  step={0.05}
                  value={config.reticleXMm}
                  onChange={(e) => updateConfig({ reticleXMm: parseFloat(e.target.value) })}
                />
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRecordedX1(config.reticleXMm)}
                    className="rounded-full bg-slate-900/[0.07] py-1 text-[11.5px] font-medium text-slate-800 hover:bg-slate-900 hover:text-white transition cursor-pointer"
                  >
                    记为第 1 亮纹 x₁
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecordedX6(config.reticleXMm)}
                    className="rounded-full bg-slate-900/[0.07] py-1 text-[11.5px] font-medium text-slate-800 hover:bg-slate-900 hover:text-white transition cursor-pointer"
                  >
                    记为第 6 亮纹 x₆
                  </button>
                </div>
              </div>

              <div className="mb-3 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">理论间距 Δx = (L/d)λ</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-rose-700">
                    {telemetry.fringeSpacingMm.toFixed(2)}
                    <span className="ml-1 text-[11px] font-normal text-slate-500">mm</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">实测反算 λ测</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-emerald-700">
                    {measuredLambdaNm !== null ? `${measuredLambdaNm.toFixed(0)}` : '待测'}
                    {measuredLambdaNm !== null && (
                      <span className="ml-1 text-[11px] font-normal text-slate-500">nm</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11.5px] leading-relaxed text-slate-700">
                x₁ = {recordedX1 !== null ? `${recordedX1.toFixed(2)} mm` : '未记'}，x₆ ={' '}
                {recordedX6 !== null ? `${recordedX6.toFixed(2)} mm` : '未记'}；Δx测 = |x₆ - x₁| / 5（注意是除以 n - 1）
              </div>
            </div>
          )}

          {activePopover === 'params' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[316px] rounded-[26px] p-4 text-slate-900 sm:p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">实验变量控制</div>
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
                {config.lightPreset !== 'white' && (
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">光波波长 λ</span>
                      <span className="font-semibold tabular-nums">{config.wavelengthNm} nm</span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={420}
                      max={700}
                      step={5}
                      value={config.wavelengthNm}
                      onChange={(e) => updateConfig({ wavelengthNm: parseFloat(e.target.value) })}
                    />
                  </div>
                )}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">双缝间距 d</span>
                    <span className="font-semibold tabular-nums">{config.slitSepMm.toFixed(2)} mm</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.15}
                    max={0.45}
                    step={0.01}
                    value={config.slitSepMm}
                    onChange={(e) => updateConfig({ slitSepMm: parseFloat(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">缝屏距 L</span>
                    <span className="font-semibold tabular-nums text-blue-700">
                      {config.screenDistM.toFixed(2)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.6}
                    max={1.4}
                    step={0.05}
                    value={config.screenDistM}
                    onChange={(e) => updateConfig({ screenDistM: parseFloat(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">单双缝不平行偏角</span>
                    <span className="font-semibold tabular-nums text-rose-700">
                      {config.slitMisalignDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0}
                    max={30}
                    step={1}
                    value={config.slitMisalignDeg}
                    onChange={(e) => updateConfig({ slitMisalignDeg: parseFloat(e.target.value) })}
                  />
                </div>
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="double-slit-interference"
              moduleTitle="双缝干涉测光的波长"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      <BottomStageBar
        presets={DOUBLE_SLIT_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={(id) => {
          setActivePreset(id as DoubleSlitPresetId);
          sceneRef.current?.setCameraPreset(id as DoubleSlitPresetId);
        }}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};
