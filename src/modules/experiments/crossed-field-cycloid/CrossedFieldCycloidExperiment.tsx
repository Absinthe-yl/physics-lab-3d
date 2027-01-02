import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Layers,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { TimelineBar } from '../../../core/ui/TimelineBar';
import {
  buildCycloidTelemetry,
  detectActiveCase,
  getPresetConfigForCase,
} from './physics';
import { CrossedFieldCycloidScene } from './CrossedFieldCycloidScene';
import {
  CYCLOID_CAMERA_PRESETS,
  CycloidCameraPresetId,
  CycloidCaseId,
  CycloidConfig,
  CycloidLabels,
  CycloidTelemetry,
  INITIAL_CYCLOID_CONFIG,
} from './types';

interface CrossedFieldCycloidExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY = buildCycloidTelemetry(
  INITIAL_CYCLOID_CONFIG,
  0,
  true,
  0.5
);

export const CrossedFieldCycloidExperiment: React.FC<
  CrossedFieldCycloidExperimentProps
> = ({ focusMode, onToggleFocus }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CrossedFieldCycloidScene | null>(null);

  const originBadgeRef = useRef<HTMLDivElement | null>(null);
  const particleBadgeRef = useRef<HTMLDivElement | null>(null);
  const auxCenterBadgeRef = useRef<HTMLDivElement | null>(null);
  const extremumBadgeRef = useRef<HTMLDivElement | null>(null);
  const fieldBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<CycloidConfig>(INITIAL_CYCLOID_CONFIG);
  const [telemetry, setTelemetry] =
    useState<CycloidTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] =
    useState<CycloidCameraPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'data' | 'params' | 'notes'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new CrossedFieldCycloidScene(
      container,
      INITIAL_CYCLOID_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: CycloidLabels) => {
          applyProjectedStyle(originBadgeRef.current, labels.originHandle);
          applyProjectedStyle(particleBadgeRef.current, labels.particleSpeed);
          applyProjectedStyle(auxCenterBadgeRef.current, labels.auxCenter);
          applyProjectedStyle(extremumBadgeRef.current, labels.extremumPoint);
          applyProjectedStyle(fieldBadgeRef.current, labels.fieldLegend);
        },
        onConfigDrag: (patch) => setConfig((prev) => ({ ...prev, ...patch })),
      }
    );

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

  const updateConfig = useCallback((patch: Partial<CycloidConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectCase = useCallback((caseId: CycloidCaseId) => {
    setConfig((prev) => getPresetConfigForCase(caseId, prev));
    sceneRef.current?.restart();
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_CYCLOID_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
    sceneRef.current?.restart();
  }, []);

  const togglePopover = (target: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === target ? 'none' : target));
  };

  const activeCase = detectActiveCase(config);

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="h-full w-full" />

      {/* Top-Center Case & Decomposition Pill */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center xl:top-5"
      >
        <div className="liquid-glass pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-full p-1">
          <button
            type="button"
            onClick={() => handleSelectCase('zero')}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer sm:px-3.5 sm:text-[12.5px] ${
              activeCase === 'zero'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            初速为零（标准摆线）
          </button>
          <button
            type="button"
            onClick={() => handleSelectCase('balanced')}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer sm:px-3.5 sm:text-[12.5px] ${
              activeCase === 'balanced'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            平衡速度（v₀ = E/B）
          </button>
          <button
            type="button"
            onClick={() => handleSelectCase('overspeed')}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer sm:px-3.5 sm:text-[12.5px] ${
              activeCase === 'overspeed'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            超速入射（v₀ &gt; E/B）
          </button>
          <div className="mx-0.5 hidden h-4 w-px bg-slate-900/10 sm:block" />
          <button
            type="button"
            onClick={() =>
              updateConfig({ showDecomposition: !config.showDecomposition })
            }
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              config.showDecomposition
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            配速拆解
          </button>
        </div>
      </div>

      {/* Projected 3D Labels (hidden only when focusMode is active) */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          ref={originBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          拖拽调 v₀ = {telemetry.v0.toFixed(2)} m/s
        </div>
        <div
          ref={particleBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          v = {telemetry.currentSpeed.toFixed(2)} m/s
        </div>
        <div
          ref={auxCenterBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          辅助圆心匀速 v配 = {telemetry.vMatch.toFixed(2)} m/s
        </div>
        <div
          ref={extremumBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-teal-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          {telemetry.extremumY < 0
            ? `最低点 |y| = ${Math.abs(telemetry.extremumY).toFixed(2)} m  v = ${telemetry.extremumSpeed.toFixed(2)} m/s`
            : `最高点 y = ${telemetry.extremumY.toFixed(2)} m  v = ${telemetry.extremumSpeed.toFixed(2)} m/s`}
        </div>
        <div
          ref={fieldBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 opacity-0 whitespace-nowrap"
        >
          E 竖直向下  B 垂直向里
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
          <Compass className="h-3.5 w-3.5" />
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

      {/* On-Demand Floating Sheet */}
      {activePopover !== 'none' && (
        <div
          style={{ marginTop: 'env(safe-area-inset-top)' }}
          className="pointer-events-none fixed right-3 top-14 z-30 flex justify-end sm:right-6 sm:top-[68px]"
        >
          {activePopover === 'data' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[336px] rounded-[26px] p-4 text-slate-900 sm:w-[356px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">
                  配速分解实时数据
                </div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mb-2.5 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-rose-700">当前合速度 v</div>
                  <div className="mt-0.5 text-[22px] font-semibold tabular-nums text-slate-900">
                    {telemetry.currentSpeed.toFixed(2)}{' '}
                    <span className="text-[12px] font-medium text-slate-500">m/s</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-emerald-700">匀速配速 v配 = E/B</div>
                  <div className="mt-0.5 text-[22px] font-semibold tabular-nums text-slate-900">
                    {telemetry.vMatch.toFixed(2)}{' '}
                    <span className="text-[12px] font-medium text-slate-500">m/s</span>
                  </div>
                </div>
              </div>

              <div className="mb-3 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-white/65 px-3 py-2.5 ring-1 ring-white/80">
                  <div className="text-[11px] text-indigo-700">圆周分速度 v圆</div>
                  <div className="mt-0.5 text-[16px] font-semibold tabular-nums text-slate-800">
                    {telemetry.vCircMag.toFixed(2)} m/s
                  </div>
                </div>
                <div className="rounded-2xl bg-white/65 px-3 py-2.5 ring-1 ring-white/80">
                  <div className="text-[11px] text-slate-500">辅助圆半径 r</div>
                  <div className="mt-0.5 text-[16px] font-semibold tabular-nums text-slate-800">
                    {telemetry.radius.toFixed(2)} m
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-slate-900/[0.07] pt-2.5 text-[12px] text-slate-600 tabular-nums">
                <div className="flex justify-between">
                  <span>最大竖直偏移 2r</span>
                  <span className="font-semibold text-slate-800">
                    {(telemetry.radius * 2).toFixed(2)} m
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>极值点速度（ωt = π）</span>
                  <span className="font-semibold text-slate-800">
                    {telemetry.extremumSpeed.toFixed(2)} m/s
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>圆周周期 T = 2πm / qB</span>
                  <span className="font-semibold text-slate-800">
                    {telemetry.period.toFixed(2)} s
                  </span>
                </div>
              </div>

              <div className="mt-3 rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11.5px] leading-relaxed text-slate-700">
                红箭头为合速度 v，绿箭头为匀速配速 v配，紫箭头为圆周分速度 v圆，满足 v = v配 + v圆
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
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">初速度 v₀</span>
                    <span className="font-semibold tabular-nums text-sky-700">
                      {config.v0.toFixed(2)} m/s
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0}
                    max={2.8}
                    step={0.05}
                    value={config.v0}
                    onChange={(e) =>
                      updateConfig({ v0: parseFloat(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">电场强度 E</span>
                    <span className="font-semibold tabular-nums text-rose-700">
                      {config.electricFieldE.toFixed(1)} V/m
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.8}
                    max={2.4}
                    step={0.1}
                    value={config.electricFieldE}
                    onChange={(e) =>
                      updateConfig({ electricFieldE: parseFloat(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">磁感应强度 B</span>
                    <span className="font-semibold tabular-nums text-blue-700">
                      {config.magneticFieldB.toFixed(1)} T
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={1.4}
                    max={2.6}
                    step={0.1}
                    value={config.magneticFieldB}
                    onChange={(e) =>
                      updateConfig({ magneticFieldB: parseFloat(e.target.value) })
                    }
                  />
                </div>
                <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-3">
                  <span className="font-medium text-slate-600">配速辅助圆与分速度</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig({
                        showDecomposition: !config.showDecomposition,
                      })
                    }
                    className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                      config.showDecomposition
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-900/[0.07] text-slate-600'
                    }`}
                  >
                    {config.showDecomposition ? '显示' : '隐藏'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="crossed-field-cycloid"
              moduleTitle="正交电磁场与配速法"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      {/* Bottom Stage Bar with Camera Presets, Precision Timeline & Focus Toggle */}
      <BottomStageBar
        presets={CYCLOID_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={(id) => {
          setActivePreset(id as CycloidCameraPresetId);
          sceneRef.current?.setCameraPreset(id as CycloidCameraPresetId);
        }}
        onToggleFocus={onToggleFocus}
        centerSlot={
          <TimelineBar
            time={telemetry.time}
            duration={telemetry.duration}
            playing={telemetry.playing}
            speed={telemetry.speedScale}
            speeds={[0.1, 0.25, 0.5, 1]}
            onTogglePlay={() => sceneRef.current?.setPlaying(!telemetry.playing)}
            onSeek={(t) => sceneRef.current?.seek(t)}
            onSpeedChange={(s) => sceneRef.current?.setSpeedScale(s)}
            onRestart={() => sceneRef.current?.restart()}
          />
        }
      />
    </div>
  );
};
