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
import { CircuitSchematicCard } from '../../../core/ui/CircuitSchematicCard';
import { CapacitorDynamicsSchematic } from '../../../core/ui/CircuitSchematics';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { evaluateCapacitorState } from './physics';
import { CapacitorDynamicsScene } from './CapacitorDynamicsScene';
import {
  CAPACITOR_CAMERA_PRESETS,
  CapacitorCircuitMode,
  CapacitorDynamicsConfig,
  CapacitorDynamicsLabels,
  CapacitorDynamicsTelemetry,
  CapacitorPresetId,
  INITIAL_CAPACITOR_CONFIG,
} from './types';

interface CapacitorDynamicsViewProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

const INITIAL_TELEMETRY = evaluateCapacitorState(INITIAL_CAPACITOR_CONFIG);

export const CapacitorDynamicsView: React.FC<CapacitorDynamicsViewProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CapacitorDynamicsScene | null>(null);

  const topPlateBadgeRef = useRef<HTMLDivElement | null>(null);
  const dielectricBadgeRef = useRef<HTMLDivElement | null>(null);
  const switchBadgeRef = useRef<HTMLDivElement | null>(null);
  const dropletBadgeRef = useRef<HTMLDivElement | null>(null);
  const electrometerBadgeRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<CapacitorDynamicsConfig>(
    INITIAL_CAPACITOR_CONFIG
  );
  const [telemetry, setTelemetry] =
    useState<CapacitorDynamicsTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<CapacitorPresetId>('front');
  const [activePopover, setActivePopover] = useState<
    'none' | 'data' | 'params' | 'notes'
  >('none');

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new CapacitorDynamicsScene(
      container,
      INITIAL_CAPACITOR_CONFIG,
      {
        onTelemetry: setTelemetry,
        onLabels: (labels: CapacitorDynamicsLabels) => {
          applyProjectedStyle(topPlateBadgeRef.current, labels.topPlate);
          applyProjectedStyle(dielectricBadgeRef.current, labels.dielectric);
          applyProjectedStyle(switchBadgeRef.current, labels.switchBadge);
          applyProjectedStyle(dropletBadgeRef.current, labels.droplet);
          applyProjectedStyle(electrometerBadgeRef.current, labels.electrometer);
        },
        onConfigChange: (patch) => {
          setConfig((prev) => ({ ...prev, ...patch }));
        },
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

  const updateConfig = useCallback(
    (patch: Partial<CapacitorDynamicsConfig>) => {
      setConfig((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleSwitchMode = useCallback(
    (mode: CapacitorCircuitMode) => {
      setConfig((prev) => ({
        ...prev,
        circuitMode: mode,
        lockedChargeNc:
          mode === 'Q_const' ? telemetry.chargeNc : prev.lockedChargeNc,
      }));
    },
    [telemetry.chargeNc]
  );

  const handleSelectPreset = useCallback((id: string) => {
    const presetId = id as CapacitorPresetId;
    setActivePreset(presetId);
    sceneRef.current?.setCameraPreset(presetId);
  }, []);

  const handleReset = useCallback(() => {
    setConfig(INITIAL_CAPACITOR_CONFIG);
    sceneRef.current?.updateConfig(INITIAL_CAPACITOR_CONFIG);
    sceneRef.current?.resetDroplet();
    setActivePreset('front');
    sceneRef.current?.setCameraPreset('front');
  }, []);

  const togglePopover = (target: 'data' | 'params' | 'notes') => {
    setActivePopover((prev) => (prev === target ? 'none' : target));
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      {/* 3D WebGL Stage */}
      <div ref={stageRef} className="h-full w-full" />

      {/* 60fps Projected 3D Labels (hidden when focusMode is active) */}
      <div
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-200 ${
          focusMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div
          ref={topPlateBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          上极板 d = {telemetry.spacingCm.toFixed(2)} cm S = {Math.round(telemetry.overlapRatio * 100)}%
        </div>
        <div
          ref={dielectricBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-sky-700 opacity-0 tabular-nums whitespace-nowrap"
        >
          电介质 εr = {telemetry.effectiveEpsR.toFixed(2)}
        </div>
        <div
          ref={switchBadgeRef}
          className={`liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold opacity-0 whitespace-nowrap ${
            telemetry.circuitMode === 'U_const'
              ? 'text-blue-700'
              : 'text-amber-700'
          }`}
        >
          {telemetry.circuitMode === 'U_const' ? '开关已闭合 U 恒定' : '开关已断开 Q 恒定'}
        </div>
        <div
          ref={dropletBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-amber-700 opacity-0 whitespace-nowrap"
        >
          带电油滴 {telemetry.dropletState}
        </div>
        <div
          ref={electrometerBadgeRef}
          className="liquid-glass fixed left-0 top-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 opacity-0 tabular-nums whitespace-nowrap"
        >
          静电计 U = {telemetry.voltageV.toFixed(1)} V
        </div>
      </div>

      {/* Top-Right Floating Control Bar */}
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

      {/* On-Demand Floating Sheet */}
      {activePopover !== 'none' && (
        <div
          style={{ marginTop: 'env(safe-area-inset-top)' }}
          className="pointer-events-none fixed right-3 top-14 z-30 flex justify-end sm:right-6 sm:top-[68px]"
        >
          {activePopover === 'data' && (
            <div className="liquid-glass-sheet pointer-events-auto w-[332px] rounded-[26px] p-4 text-slate-900 sm:w-[348px] sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="text-[15px] font-semibold tracking-tight">
                    电容器动态监测
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {telemetry.circuitMode === 'U_const'
                      ? '闭合连电源 电压 U 恒定'
                      : '充电后断开 电荷量 Q 恒定'}
                  </div>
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
                  <div className="text-[11px] text-slate-500">极板间电压 U</div>
                  <div className="mt-0.5 text-[22px] font-semibold tracking-tight text-slate-900 tabular-nums">
                    {telemetry.voltageV.toFixed(1)}
                    <span className="ml-1 text-[12px] font-normal text-slate-500">V</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/75 p-3 ring-1 ring-white/90">
                  <div className="text-[11px] text-slate-500">极板间场强 E</div>
                  <div className="mt-0.5 text-[22px] font-semibold tracking-tight text-blue-700 tabular-nums">
                    {telemetry.fieldKvPerM.toFixed(2)}
                    <span className="ml-1 text-[11px] font-normal text-slate-500">kV/m</span>
                  </div>
                </div>
              </div>

              <div className="mb-3 space-y-1.5 rounded-2xl bg-white/65 p-3 text-[12px] ring-1 ring-white/85">
                <div className="flex justify-between">
                  <span className="text-slate-500">电容 C = εrS / (4πkd)</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {telemetry.capacitancePf.toFixed(2)} pF
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">电荷量 Q = CU</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {telemetry.chargeNc.toFixed(2)} nC
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-900/[0.06] pt-1.5">
                  <span className="text-slate-500">带电油滴受力 qE / mg</span>
                  <span className="font-semibold tabular-nums text-amber-700">
                    {telemetry.dropletForceRatio.toFixed(2)} ({telemetry.dropletState})
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11.5px] leading-relaxed text-slate-600">
                {telemetry.circuitMode === 'U_const'
                  ? 'U 恒定：E = U / d，仅改变间距 d 会改变场强与油滴平衡'
                  : 'Q 恒定：E = 4πkQ / (εrS)，与间距 d 无关，拉远极板时静电计张角变大但油滴仍悬停'}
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
                {/* Circuit mode */}
                <div>
                  <div className="mb-1.5 font-medium text-slate-600">电源开关状态</div>
                  <div className="grid grid-cols-2 rounded-full bg-slate-900/[0.06] p-0.5">
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('U_const')}
                      className={`rounded-full py-1.5 text-[12px] font-medium transition cursor-pointer ${
                        config.circuitMode === 'U_const'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      闭合 (U 恒定)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('Q_const')}
                      className={`rounded-full py-1.5 text-[12px] font-medium transition cursor-pointer ${
                        config.circuitMode === 'Q_const'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      断开 (Q 恒定)
                    </button>
                  </div>
                </div>

                {/* Spacing d */}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">极板间距 d</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {config.spacingCm.toFixed(2)} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={1.2}
                    max={3.6}
                    step={0.05}
                    value={config.spacingCm}
                    onChange={(e) =>
                      updateConfig({ spacingCm: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Overlap area S */}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">正对面积 S / S₀</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {Math.round(config.overlapRatio * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0.45}
                    max={1.0}
                    step={0.05}
                    value={config.overlapRatio}
                    onChange={(e) =>
                      updateConfig({ overlapRatio: parseFloat(e.target.value) })
                    }
                  />
                </div>

                {/* Dielectric insertion */}
                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-slate-600">电介质插入比例</span>
                    <span className="font-semibold tabular-nums text-sky-700">
                      {Math.round(config.dielectricInsertion * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="ios-slider w-full"
                    min={0}
                    max={1}
                    step={0.05}
                    value={config.dielectricInsertion}
                    onChange={(e) =>
                      updateConfig({
                        dielectricInsertion: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                {/* Toggle field lines */}
                <div className="flex items-center justify-between border-t border-slate-900/[0.07] pt-3">
                  <span className="font-medium text-slate-600">电场线与油滴受力</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig({
                        showFieldAndForces: !config.showFieldAndForces,
                      })
                    }
                    className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                      config.showFieldAndForces
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-900/[0.07] text-slate-600'
                    }`}
                  >
                    {config.showFieldAndForces ? '显示' : '隐藏'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activePopover === 'notes' && (
            <NotesSheet
              moduleId="capacitor-dynamics"
              moduleTitle="平行板电容器动态分析"
              onClose={() => setActivePopover('none')}
            />
          )}
        </div>
      )}

      {/* Top-Left Live Circuit Schematic */}
      <CircuitSchematicCard
        subtitle={
          config.circuitMode === 'U_const'
            ? '闭合接电源：电压 U 恒定'
            : '断开电源：电荷量 Q 恒定'
        }
      >
        <CapacitorDynamicsSchematic
          circuitMode={config.circuitMode}
          hasDielectric={config.dielectricInsertion > 0.05}
        />
      </CircuitSchematicCard>

      {/* Bottom Stage Bar */}
      <BottomStageBar
        presets={CAPACITOR_CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};
