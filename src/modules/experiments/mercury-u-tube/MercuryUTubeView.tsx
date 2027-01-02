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
  UTubeMode,
} from './types';

interface MercuryUTubeViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY = solveMercuryUTube(INITIAL_MERCURY_UTUBE_CONFIG);

const MODE_TABS: Array<{ id: UTubeMode; label: string }> = [
  { id: 'add-hg', label: '加汞压缩' },
  { id: 'dual-gas', label: '双气柱假设法' },
  { id: 'accel', label: '超重失重' },
  { id: 'tilt', label: '倾斜液柱' },
];

export const MercuryUTubeView: React.FC<MercuryUTubeViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<MercuryUTubeScene | null>(null);

  const gasARef = useRef<HTMLDivElement | null>(null);
  const rightTopRef = useRef<HTMLDivElement | null>(null);
  const dhRef = useRef<HTMLDivElement | null>(null);
  const hintRef = useRef<HTMLDivElement | null>(null);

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
        applyProjectedStyle(gasARef.current, labels.gasA);
        applyProjectedStyle(rightTopRef.current, labels.rightTop);
        applyProjectedStyle(dhRef.current, labels.deltaH);
        applyProjectedStyle(hintRef.current, labels.actionHint);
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

  const handleSelectMode = useCallback((mode: UTubeMode) => {
    setConfig((prev) => ({
      ...prev,
      mode,
      addedHgCm: mode === 'add-hg' ? 12 : prev.addedHgCm,
      commonDeltaTK: mode === 'dual-gas' ? 80 : 0,
      accelMs2: mode === 'accel' ? -9.8 : 0,
      tiltDeg: mode === 'tilt' ? 40 : 0,
    }));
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

      {/* Top-Center 4-Exam-Model Switcher Pill */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center xl:top-5"
      >
        <div className="liquid-glass pointer-events-auto flex items-center gap-0.5 rounded-full p-1">
          {MODE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectMode(tab.id)}
              className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
                config.mode === tab.id
                  ? 'liquid-glass-active text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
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
          ref={gasARef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          左气柱 A: L = {telemetry.gasALengthCm.toFixed(1)} cm pA = {telemetry.pACmHg.toFixed(1)} cmHg
        </div>
        <div
          ref={rightTopRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          {config.mode === 'dual-gas'
            ? `右气柱 B: L = ${telemetry.gasBLengthCm.toFixed(1)} cm pB = ${telemetry.pBCmHg.toFixed(1)} cmHg`
            : '开口通大气 p₀ = 76.0 cmHg'}
        </div>
        <div
          ref={dhRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          {config.mode === 'tilt'
            ? `竖直高差 h竖 = ${telemetry.effectiveHeadCmHg.toFixed(1)} cm`
            : `液面差 Δh = ${telemetry.deltaHCm.toFixed(1)} cm`}
        </div>
        <div
          ref={hintRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          {config.mode === 'tilt'
            ? `拖拽倾角 θ = ${config.tiltDeg}°`
            : config.mode === 'accel'
              ? `g等效 = ${telemetry.gEffMs2.toFixed(1)} m/s² (a = ${config.accelMs2 >= 0 ? '+' : ''}${config.accelMs2.toFixed(1)})`
              : config.mode === 'dual-gas'
                ? `两侧同升温 ΔT = ${config.commonDeltaTK >= 0 ? '+' : ''}${config.commonDeltaTK} K`
                : `左液面上升 x = ${telemetry.leftRiseCm.toFixed(1)} cm`}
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
            <div className="liquid-glass-sheet pointer-events-auto w-[340px] rounded-[26px] p-4 text-slate-900 sm:w-[356px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">U 型管平衡解析</div>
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
                  <div className="text-[11px] text-slate-500">左封闭气压 pA</div>
                  <div className="mt-0.5 text-[21px] font-semibold tabular-nums text-amber-700">
                    {telemetry.pACmHg.toFixed(1)}
                    <span className="ml-1 text-[11px] font-normal text-slate-500">cmHg</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">有效液柱压差</div>
                  <div className="mt-0.5 text-[21px] font-semibold tabular-nums text-rose-700">
                    {telemetry.effectiveHeadCmHg.toFixed(1)}
                    <span className="ml-1 text-[11px] font-normal text-slate-500">cmHg</span>
                  </div>
                </div>
              </div>
              <div className="mb-3 space-y-1.5 rounded-2xl bg-white/65 p-3 text-[12px] ring-1 ring-white/85">
                <div className="flex justify-between">
                  <span className="text-slate-500">左气柱长 LA</span>
                  <span className="font-semibold tabular-nums">{telemetry.gasALengthCm.toFixed(1)} cm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">沿管液面差 Δh</span>
                  <span className="font-semibold tabular-nums">{telemetry.deltaHCm.toFixed(1)} cm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">右侧压强 pB</span>
                  <span className="font-semibold tabular-nums">{telemetry.pBCmHg.toFixed(1)} cmHg</span>
                </div>
              </div>
              <div className="space-y-1 rounded-xl bg-slate-900/[0.04] px-3 py-2.5 text-[11.5px] leading-relaxed text-slate-700">
                <div className="font-medium text-slate-900">{telemetry.conclusionText}</div>
                <div className="text-slate-600">{telemetry.formulaLine}</div>
              </div>
            </div>
          )}

          {activePopover === 'params' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[316px] rounded-[26px] p-4 text-slate-900 sm:p-5">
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
                {config.mode === 'add-hg' && (
                  <>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-600">右管注入水银量 H</span>
                        <span className="font-semibold tabular-nums text-rose-700">
                          {config.addedHgCm >= 0 ? '+' : ''}
                          {config.addedHgCm} cm
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={-8}
                        max={24}
                        step={1}
                        value={config.addedHgCm}
                        onChange={(e) => updateConfig({ addedHgCm: parseFloat(e.target.value) })}
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-600">气体温度 T</span>
                        <span className="font-semibold tabular-nums">{config.tempAK} K</span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={250}
                        max={420}
                        step={5}
                        value={config.tempAK}
                        onChange={(e) => updateConfig({ tempAK: parseFloat(e.target.value) })}
                      />
                    </div>
                  </>
                )}

                {config.mode === 'dual-gas' && (
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">双管同步升温 ΔT</span>
                      <span className="font-semibold tabular-nums text-amber-700">
                        {config.commonDeltaTK >= 0 ? '+' : ''}
                        {config.commonDeltaTK} K
                      </span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={-60}
                      max={150}
                      step={5}
                      value={config.commonDeltaTK}
                      onChange={(e) => updateConfig({ commonDeltaTK: parseFloat(e.target.value) })}
                    />
                  </div>
                )}

                {config.mode === 'accel' && (
                  <>
                    <div>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-600">竖直加速度 a</span>
                        <span className="font-semibold tabular-nums text-blue-700">
                          {config.accelMs2 >= 0 ? '+' : ''}
                          {config.accelMs2.toFixed(1)} m/s²
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={-9.8}
                        max={10.0}
                        step={0.2}
                        value={config.accelMs2}
                        onChange={(e) => updateConfig({ accelMs2: parseFloat(e.target.value) })}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => updateConfig({ accelMs2: -9.8 })}
                        className="rounded-full bg-slate-900/[0.06] py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-900 hover:text-white transition cursor-pointer"
                      >
                        自由落体
                      </button>
                      <button
                        type="button"
                        onClick={() => updateConfig({ accelMs2: 0 })}
                        className="rounded-full bg-slate-900/[0.06] py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-900 hover:text-white transition cursor-pointer"
                      >
                        静止
                      </button>
                      <button
                        type="button"
                        onClick={() => updateConfig({ accelMs2: 9.8 })}
                        className="rounded-full bg-slate-900/[0.06] py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-900 hover:text-white transition cursor-pointer"
                      >
                        超重 +g
                      </button>
                    </div>
                  </>
                )}

                {config.mode === 'tilt' && (
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium text-slate-600">管身倾角 θ</span>
                      <span className="font-semibold tabular-nums text-rose-700">{config.tiltDeg}°</span>
                    </div>
                    <input
                      type="range"
                      className="ios-slider w-full"
                      min={0}
                      max={65}
                      step={1}
                      value={config.tiltDeg}
                      onChange={(e) => updateConfig({ tiltDeg: parseFloat(e.target.value) })}
                    />
                  </div>
                )}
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
