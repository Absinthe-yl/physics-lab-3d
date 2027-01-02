import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Atom,
  NotebookPen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { buildRutherfordTelemetry, solveRutherfordPath } from './physics';
import { RutherfordScatteringScene } from './RutherfordScatteringScene';
import {
  INITIAL_RUTHERFORD_CONFIG,
  RUTHERFORD_CAMERA_PRESETS,
  RutherfordConfig,
  RutherfordLabels,
  RutherfordPresetId,
  RutherfordTelemetry,
} from './types';

interface RutherfordScatteringViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY = buildRutherfordTelemetry(
  INITIAL_RUTHERFORD_CONFIG,
  solveRutherfordPath(
    INITIAL_RUTHERFORD_CONFIG.impactParam,
    INITIAL_RUTHERFORD_CONFIG.kineticEnergyMev,
    INITIAL_RUTHERFORD_CONFIG.targetZ,
    INITIAL_RUTHERFORD_CONFIG.atomModel
  )
);

export const RutherfordScatteringView: React.FC<RutherfordScatteringViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<RutherfordScatteringScene | null>(null);

  const nucRef = useRef<HTMLDivElement | null>(null);
  const gunRef = useRef<HTMLDivElement | null>(null);
  const exitRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<RutherfordConfig>(INITIAL_RUTHERFORD_CONFIG);
  const [telemetry, setTelemetry] = useState<RutherfordTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<RutherfordPresetId>('front');
  const [activePopover, setActivePopover] = useState<'none' | 'data' | 'params' | 'notes'>('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new RutherfordScatteringScene(container, INITIAL_RUTHERFORD_CONFIG, {
      onTelemetry: setTelemetry,
      onLabels: (labels: RutherfordLabels) => {
        applyProjectedStyle(nucRef.current, labels.nucleus);
        applyProjectedStyle(gunRef.current, labels.probeGun);
        applyProjectedStyle(exitRef.current, labels.exitAngle);
      },
      onImpactDrag: (impactParam) => setConfig((prev) => ({ ...prev, impactParam })),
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

  const updateConfig = useCallback((patch: Partial<RutherfordConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_RUTHERFORD_CONFIG);
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const togglePopover = (t: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === t ? 'none' : t));
  };

  const epPct = Math.round((telemetry.maxEpAtClosestMev / Math.max(0.1, telemetry.kineticEnergyMev)) * 100);
  const ekPct = 100 - epPct;

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={stageRef} className="h-full w-full" />

      {/* Top-Center Nuclear vs Thomson Plum-Pudding Contrast Pill */}
      <div
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center xl:top-5"
      >
        <div className="liquid-glass pointer-events-auto flex items-center gap-0.5 rounded-full p-1">
          <button
            type="button"
            onClick={() => updateConfig({ atomModel: 'rutherford' })}
            className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              config.atomModel === 'rutherford'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            核式结构（卢瑟福）
          </button>
          <button
            type="button"
            onClick={() => updateConfig({ atomModel: 'thomson' })}
            className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition cursor-pointer ${
              config.atomModel === 'thomson'
                ? 'liquid-glass-active text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            枣饼模型（汤姆孙对照）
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
          ref={nucRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 opacity-0 whitespace-nowrap"
        >
          {config.atomModel === 'rutherford'
            ? `集中靶核 Z = ${telemetry.targetZ}`
            : '正电荷均匀分布（枣饼）'}
        </div>
        <div
          ref={gunRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          拖拽瞄准距 b = {telemetry.impactParam.toFixed(2)}
        </div>
        <div
          ref={exitRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          散射角 θ = {telemetry.scatteringDeg.toFixed(1)}°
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
          <Atom className="h-3.5 w-3.5" />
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
                <div className="text-[15px] font-semibold tracking-tight">散射角与最近点能量守恒</div>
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
                  <div className="text-[11px] text-slate-500">散射偏转角 θ</div>
                  <div className="mt-0.5 text-[22px] font-semibold tabular-nums text-rose-700">
                    {telemetry.scatteringDeg.toFixed(1)}°
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">最近距离 rmin</div>
                  <div className="mt-0.5 text-[22px] font-semibold tabular-nums text-slate-900">
                    {telemetry.closestApproachFm.toFixed(1)}
                    <span className="ml-1 text-[11px] font-normal text-slate-500">fm</span>
                  </div>
                </div>
              </div>

              {/* Energy conservation bar at closest approach: Ek + Ep = Ek0 */}
              <div className="mb-3 rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                <div className="mb-1.5 flex justify-between text-[11.5px] font-medium">
                  <span className="text-blue-700">最近点动能 Ek = {telemetry.minEkAtClosestMev.toFixed(2)} MeV</span>
                  <span className="text-amber-700">电势能 Ep = {telemetry.maxEpAtClosestMev.toFixed(2)} MeV</span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div className="bg-blue-600 transition-all" style={{ width: `${ekPct}%` }} />
                  <div className="bg-amber-500 transition-all" style={{ width: `${epPct}%` }} />
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11.5px] leading-relaxed text-slate-700">
                {config.atomModel === 'rutherford'
                  ? `正碰最近距离 d₀ = 2kZe²/Ek = ${telemetry.headOnMinFm.toFixed(1)} fm；b 越小斥力越强、电势能占比越大`
                  : '汤姆孙枣饼模型正电荷分散，库仑斥力极弱，根本无法产生大角度散射，因此被实验推翻'}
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
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">瞄准距离 b</span>
                    <span className="font-semibold tabular-nums text-rose-700">{config.impactParam.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.04}
                    max={2.0}
                    step={0.04}
                    value={config.impactParam}
                    onChange={(e) => updateConfig({ impactParam: parseFloat(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">α 粒子初动能 Ek</span>
                    <span className="font-semibold tabular-nums">{config.kineticEnergyMev.toFixed(1)} MeV</span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={3.0}
                    max={9.0}
                    step={0.5}
                    value={config.kineticEnergyMev}
                    onChange={(e) => updateConfig({ kineticEnergyMev: parseFloat(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="mb-1.5 font-medium text-slate-600">靶核材料（改变核电荷数 Z）</div>
                  <div className="grid grid-cols-3 rounded-full bg-slate-900/[0.06] p-0.5">
                    {[
                      { z: 29, label: '铜 (29)' },
                      { z: 47, label: '银 (47)' },
                      { z: 79, label: '金 (79)' },
                    ].map((item) => (
                      <button
                        key={item.z}
                        type="button"
                        onClick={() => updateConfig({ targetZ: item.z })}
                        className={`rounded-full py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
                          config.targetZ === item.z ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="rutherford-scattering"
              moduleTitle="卢瑟福 α 粒子散射"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      <BottomStageBar
        presets={RUTHERFORD_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={(id) => {
          setActivePreset(id as RutherfordPresetId);
          sceneRef.current?.setCameraPreset(id as RutherfordPresetId);
        }}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};
