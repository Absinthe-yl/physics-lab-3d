import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  Target,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { buildFocusingTelemetry, solveFocusingBeams } from './physics';
import { MagneticFocusingScene } from './MagneticFocusingScene';
import {
  INITIAL_MAGNETIC_FOCUSING_CONFIG,
  MAGNETIC_FOCUSING_CAMERA_PRESETS,
  MagneticFocusingConfig,
  MagneticFocusingLabels,
  MagneticFocusingMode,
  MagneticFocusingPresetId,
  MagneticFocusingTelemetry,
  MagneticParticleSpecies,
} from './types';

interface MagneticFocusingViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_RAYS = solveFocusingBeams(INITIAL_MAGNETIC_FOCUSING_CONFIG);
const INITIAL_TELEMETRY = buildFocusingTelemetry(
  INITIAL_MAGNETIC_FOCUSING_CONFIG,
  INITIAL_RAYS,
  true,
  0
);

export const MagneticFocusingView: React.FC<MagneticFocusingViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<MagneticFocusingScene | null>(null);

  const oBadgeRef = useRef<HTMLDivElement | null>(null);
  const opBadgeRef = useRef<HTMLDivElement | null>(null);
  const qBadgeRef = useRef<HTMLDivElement | null>(null);
  const pBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<MagneticFocusingConfig>(
    INITIAL_MAGNETIC_FOCUSING_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<MagneticFocusingTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] =
    useState<MagneticFocusingPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'data' | 'params' | 'notes'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new MagneticFocusingScene(
      container,
      INITIAL_MAGNETIC_FOCUSING_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: MagneticFocusingLabels) => {
          applyProjectedStyle(oBadgeRef.current, labels.fieldCenter);
          applyProjectedStyle(opBadgeRef.current, labels.orbitCenter);
          applyProjectedStyle(qBadgeRef.current, labels.focusPoint);
          applyProjectedStyle(pBadgeRef.current, labels.entryPoint);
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

  const updateConfig = useCallback((patch: Partial<MagneticFocusingConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSnapFocusCondition = useCallback(() => {
    const clampedB = Math.max(0.5, Math.min(2.0, Math.round(telemetry.requiredFocusBT * 20) / 20));
    setConfig((prev) => ({ ...prev, fieldBT: clampedB }));
  }, [telemetry.requiredFocusBT]);

  const handleSelectMode = useCallback((mode: MagneticFocusingMode) => {
    setConfig((prev) => ({ ...prev, mode }));
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_MAGNETIC_FOCUSING_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const togglePopover = (t: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === t ? 'none' : t));
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="h-full w-full" />

      {/* Top-Center Mode Pill */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center xl:top-5"
      >
        <div className="liquid-glass pointer-events-auto flex items-center gap-1 rounded-full p-1">
          <button
            type="button"
            onClick={() => handleSelectMode('focus')}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              config.mode === 'focus'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            磁聚焦
          </button>
          <button
            type="button"
            onClick={() => handleSelectMode('diverge')}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              config.mode === 'diverge'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            磁发散
          </button>
          <div className="mx-0.5 h-4 w-px bg-slate-900/10" />
          <button
            type="button"
            onClick={handleSnapFocusCondition}
            className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11.5px] font-medium text-emerald-700 transition hover:bg-emerald-50 cursor-pointer"
          >
            <Target className="h-3 w-3" />
            调至 R = R₀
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
          ref={oBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-blue-800 opacity-0 tabular-nums whitespace-nowrap"
        >
          磁场圆心 O (R₀ = {telemetry.fieldRadiusM.toFixed(2)} m, B = {telemetry.fieldBT.toFixed(2)} T)
        </div>
        <div
          ref={opBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          轨道圆心 O' (R = mv/qB = {telemetry.orbitRadiusM.toFixed(2)} m)
        </div>
        <div
          ref={qBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-emerald-700 opacity-0 whitespace-nowrap"
        >
          {config.mode === 'focus'
            ? telemetry.isPerfectCondition
              ? '汇聚同一点 Q（菱形四边 = R₀）'
              : '未聚焦（R ≠ R₀ 出现像差）'
            : telemetry.isPerfectCondition
              ? '平行出射（R = R₀）'
              : '非平行发散（R ≠ R₀）'}
        </div>
        <div
          ref={pBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-slate-700 opacity-0 whitespace-nowrap"
        >
          入射点 P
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

      {/* Floating Sheet */}
      {activePopover !== 'none' && (
        <div
          style={{ marginTop: 'env(safe-area-inset-top)' }}
          className="pointer-events-none fixed right-3 top-14 z-30 flex justify-end sm:right-6 sm:top-[68px]"
        >
          {activePopover === 'data' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[340px] rounded-[26px] p-4 text-slate-900 sm:w-[356px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[15px] font-semibold tracking-tight">
                  {config.mode === 'focus' ? '磁聚焦条件与菱形证明' : '磁发散条件与菱形证明'}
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
              <div className="mb-3 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">轨道半径 R = mv/(qB)</div>
                  <div className={`mt-0.5 text-[21px] font-semibold tabular-nums ${telemetry.isPerfectCondition ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {telemetry.orbitRadiusM.toFixed(2)}
                    <span className="ml-1 text-[11px] font-normal text-slate-500">m</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">聚焦所需磁场 B临</div>
                  <div className="mt-0.5 text-[21px] font-semibold tabular-nums text-blue-700">
                    {telemetry.requiredFocusBT.toFixed(2)}
                    <span className="ml-1 text-[11px] font-normal text-slate-500">T</span>
                  </div>
                </div>
              </div>
              <div className="mb-3 space-y-1.5 rounded-2xl bg-white/65 p-3 text-[12px] ring-1 ring-white/85">
                <div className="flex justify-between">
                  <span className="text-slate-500">当前粒子</span>
                  <span className="font-semibold">{telemetry.speciesLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">半径比 R / R₀</span>
                  <span className="font-semibold tabular-nums">{telemetry.ratioRToR0.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{config.mode === 'focus' ? '出射弥散宽度' : '出射角发散'}</span>
                  <span className="font-semibold tabular-nums">
                    {config.mode === 'focus' ? `${telemetry.focusSpreadM.toFixed(2)} m` : `${telemetry.focusSpreadM.toFixed(1)}°`}
                  </span>
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/[0.04] px-3 py-2.5 text-[11.5px] leading-relaxed text-slate-700">
                {telemetry.isPerfectCondition
                  ? 'OP = OQ = O\'P = O\'Q = R₀ 构成菱形 ⇒ OQ ∥ O\'P 垂直于入射速度，所有射线必汇聚于最高点 Q'
                  : '换用氘核/α 粒子（比荷减半）时 R 变为 2 倍，需将磁场 B 增大为 2 倍才能重新聚焦'}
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
                <div>
                  <div className="mb-1.5 font-medium text-slate-600">粒子种类（改变比荷 q/m）</div>
                  <div className="grid grid-cols-3 rounded-full bg-slate-900/[0.06] p-0.5">
                    {([
                      ['proton', '质子'],
                      ['deuteron', '氘核'],
                      ['alpha', 'α粒子'],
                    ] as Array<[MagneticParticleSpecies, string]>).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateConfig({ species: id })}
                        className={`rounded-full py-1 text-[11.5px] font-medium transition cursor-pointer ${
                          config.species === id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">入射速率 v</span>
                    <span className="font-semibold tabular-nums text-rose-700">
                      {config.speedUnit.toFixed(2)}×10⁵ m/s
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.8}
                    max={3.6}
                    step={0.05}
                    value={config.speedUnit}
                    onChange={(e) => updateConfig({ speedUnit: parseFloat(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">磁感应强度 B</span>
                    <span className="font-semibold tabular-nums text-blue-700">
                      {config.fieldBT.toFixed(2)} T
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={config.fieldBT}
                    onChange={(e) => updateConfig({ fieldBT: parseFloat(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">圆形磁场半径 R₀</span>
                    <span className="font-semibold tabular-nums">{config.fieldRadiusM.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={1.2}
                    max={2.2}
                    step={0.05}
                    value={config.fieldRadiusM}
                    onChange={(e) => updateConfig({ fieldRadiusM: parseFloat(e.target.value) })}
                  />
                </div>
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="magnetic-focusing"
              moduleTitle="磁聚焦与磁发散"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      <BottomStageBar
        presets={MAGNETIC_FOCUSING_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={(id) => {
          setActivePreset(id as MagneticFocusingPresetId);
          sceneRef.current?.setCameraPreset(id as MagneticFocusingPresetId);
        }}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};
