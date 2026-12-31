import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { applyProjectedStyle } from '../../../core/three/projection';
import { BottomStageBar } from '../../../core/ui/BottomStageBar';
import { NotesSheet } from '../../../core/ui/NotesSheet';
import { SegmentedControl } from '../../../core/ui/SegmentedControl';
import { CyclotronMassSpecScene } from './CyclotronMassSpecScene';
import { solveCyclotron, solveMassSpectrometer } from './physics';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  CombinedTelemetry,
  CYCLOTRON_MAX_B,
  CYCLOTRON_MAX_R_M,
  CYCLOTRON_MAX_U_KV,
  CYCLOTRON_MIN_B,
  CYCLOTRON_MIN_R_M,
  CYCLOTRON_MIN_U_KV,
  CYCLOTRON_PARTICLES,
  CyclotronMassSpecConfig,
  CyclotronParticleId,
  ExperimentMode,
  INITIAL_CONFIG,
  MASS_SPEC_MAX_B1,
  MASS_SPEC_MAX_B2,
  MASS_SPEC_MAX_E_KVM,
  MASS_SPEC_MIN_B1,
  MASS_SPEC_MIN_B2,
  MASS_SPEC_MIN_E_KVM,
  ProjectedLabels,
} from './types';

const INITIAL_TELEMETRY: CombinedTelemetry = {
  cyclotron: solveCyclotron(INITIAL_CONFIG, 0),
  massSpec: solveMassSpectrometer(INITIAL_CONFIG),
};

interface CyclotronMassSpecExperimentProps {
  focusMode: boolean;
  onToggleFocus: () => void;
}

export const CyclotronMassSpecExperiment: React.FC<CyclotronMassSpecExperimentProps> = ({
  focusMode,
  onToggleFocus,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CyclotronMassSpecScene | null>(null);

  // 60fps imperative DOM label refs (zero React re-renders)
  const cycBRef = useRef<HTMLDivElement | null>(null);
  const cycERef = useRef<HTMLDivElement | null>(null);
  const cycRRef = useRef<HTMLDivElement | null>(null);
  const cycExitRef = useRef<HTMLDivElement | null>(null);
  const msSelRef = useRef<HTMLDivElement | null>(null);
  const msB2Ref = useRef<HTMLDivElement | null>(null);
  const msProbeRef = useRef<HTMLDivElement | null>(null);
  const msSpot0Ref = useRef<HTMLDivElement | null>(null);
  const msSpot1Ref = useRef<HTMLDivElement | null>(null);
  const msSpot2Ref = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<CyclotronMassSpecConfig>(INITIAL_CONFIG);
  const [telemetry, setTelemetry] = useState<CombinedTelemetry>(INITIAL_TELEMETRY);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('overview');
  const [activePopover, setActivePopover] = useState<'none' | 'notes' | 'data' | 'params'>('none');

  const updateConfig = useCallback((patch: Partial<CyclotronMassSpecConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const scene = new CyclotronMassSpecScene(container, INITIAL_CONFIG, {
      onTelemetry: setTelemetry,
      onConfigChange: (patch) => {
        setConfig((prev) => ({ ...prev, ...patch }));
      },
      onLabels: (labels: ProjectedLabels) => {
        applyProjectedStyle(cycBRef.current, labels.cycFieldB);
        applyProjectedStyle(cycERef.current, labels.cycFieldE);
        applyProjectedStyle(cycRRef.current, labels.cycRadius);
        applyProjectedStyle(cycExitRef.current, labels.cycExit);
        applyProjectedStyle(msSelRef.current, labels.msSelector);
        applyProjectedStyle(msB2Ref.current, labels.msFieldB2);
        applyProjectedStyle(msProbeRef.current, labels.msProbe);
        applyProjectedStyle(msSpot0Ref.current, labels.msSpot0);
        applyProjectedStyle(msSpot1Ref.current, labels.msSpot1);
        applyProjectedStyle(msSpot2Ref.current, labels.msSpot2);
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

  const handleSelectPreset = useCallback((presetId: string) => {
    const id = presetId as CameraPresetId;
    setActivePreset(id);
    sceneRef.current?.setCameraPreset(id);
  }, []);

  const handleLaunch = useCallback(() => {
    sceneRef.current?.launchNewPulse();
  }, []);

  const handleReset = useCallback(() => {
    setConfig((prev) => ({ ...INITIAL_CONFIG, mode: prev.mode }));
    setActivePreset('overview');
    sceneRef.current?.setCameraPreset('overview');
    sceneRef.current?.launchNewPulse();
  }, []);

  const isCyclotron = config.mode === 'cyclotron';
  const cyc = telemetry.cyclotron;
  const ms = telemetry.massSpec;

  // Sleek 2-slider liquid-glass quick control dock
  const controlDock = isCyclotron ? (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-emerald-700">
          磁感应强度 B
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={CYCLOTRON_MIN_B}
          max={CYCLOTRON_MAX_B}
          step={0.05}
          value={config.cyclotronB}
          onChange={(e) => updateConfig({ cyclotronB: parseFloat(e.target.value) })}
          aria-label="磁感应强度"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.cyclotronB.toFixed(2)} T
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-amber-700">
          加速电压 U
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={CYCLOTRON_MIN_U_KV}
          max={CYCLOTRON_MAX_U_KV}
          step={10}
          value={config.cyclotronUKv}
          onChange={(e) => updateConfig({ cyclotronUKv: parseFloat(e.target.value) })}
          aria-label="加速电压"
        />
        <span className="w-14 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.cyclotronUKv.toFixed(0)} kV
        </span>
      </div>
    </div>
  ) : (
    <div className="liquid-glass flex flex-col md:flex-row items-stretch md:items-center gap-2.5 md:gap-4 rounded-[22px] md:rounded-full px-4 md:px-5 py-3 md:py-2 text-slate-900">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-amber-700">
          选择电场 E
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={MASS_SPEC_MIN_E_KVM}
          max={MASS_SPEC_MAX_E_KVM}
          step={2}
          value={config.selectorEKvm}
          onChange={(e) => updateConfig({ selectorEKvm: parseFloat(e.target.value) })}
          aria-label="速度选择器电场强度"
        />
        <span className="w-16 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.selectorEKvm.toFixed(0)} kV/m
        </span>
      </div>

      <div className="h-px w-full md:h-5 md:w-px shrink-0 bg-slate-900/10" />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-[12px] font-semibold text-emerald-700">
          偏转磁场 B₂
        </span>
        <input
          type="range"
          className="ios-slider min-w-0 flex-1 lg:w-28 lg:flex-none"
          min={MASS_SPEC_MIN_B2}
          max={MASS_SPEC_MAX_B2}
          step={0.01}
          value={config.deflectB2}
          onChange={(e) => updateConfig({ deflectB2: parseFloat(e.target.value) })}
          aria-label="偏转磁场"
        />
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-[12px] font-medium text-slate-600 tabular-nums">
          {config.deflectB2.toFixed(2)} T
        </span>
      </div>
    </div>
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5] select-none">
      {/* Full-Bleed 3D Studio Stage */}
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* 3D-Tracked Liquid Glass Mini-Pills (hidden only when focusMode is active) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${
          focusMode ? 'hidden' : ''
        }`}
      >
        {/* Cyclotron 3D labels */}
        <div
          ref={cycBRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums opacity-0"
        >
          B {config.cyclotronB.toFixed(2)} T ↓
        </div>

        <div
          ref={cycERef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${
            cyc.electricDir === 1 ? 'text-amber-700' : 'text-sky-700'
          }`}
        >
          交变电场 E {cyc.electricDir === 1 ? '→' : '←'}
        </div>

        <div
          ref={cycRRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 tabular-nums opacity-0"
        >
          拖动手柄 Rmax {(config.cyclotronRM * 100).toFixed(1)} cm
        </div>

        <div
          ref={cycExitRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums opacity-0"
        >
          出口 Ekmax {cyc.maxEnergyMev.toFixed(2)} MeV
        </div>

        {/* Mass Spectrometer 3D labels */}
        <div
          ref={msSelRef}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums opacity-0"
        >
          速度选择器 v₀ {ms.selectedVelocityKms.toFixed(0)} km/s
        </div>

        <div
          ref={msB2Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums opacity-0"
        >
          偏转磁场 B₂ {config.deflectB2.toFixed(2)} T ↓
        </div>

        <div
          ref={msProbeRef}
          className={`liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums opacity-0 ${
            ms.matchedIonSymbol ? 'text-emerald-700' : 'text-sky-700'
          }`}
        >
          探针 d {ms.probePosCm.toFixed(2)} cm
          {ms.matchedIonSymbol ? ` ${ms.matchedIonSymbol}` : ''}
        </div>

        <div
          ref={msSpot0Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-sky-700 tabular-nums opacity-0"
        >
          ¹H⁺ {ms.ions[0]?.diameterCm.toFixed(1)} cm
        </div>

        <div
          ref={msSpot1Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums opacity-0"
        >
          ²H⁺ {ms.ions[1]?.diameterCm.toFixed(1)} cm
        </div>

        <div
          ref={msSpot2Ref}
          className="liquid-glass absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-orange-700 tabular-nums opacity-0"
        >
          ⁴He⁺ {ms.ions[2]?.diameterCm.toFixed(1)} cm
        </div>
      </div>

      {/* Top-Right Floating Glass Controls (top-left kept clear for Home button) */}
      <div
        className="pointer-events-none fixed inset-x-3 sm:inset-x-auto sm:right-6 top-3 sm:top-5 z-30 flex flex-col items-end gap-2.5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-end pl-12 sm:pl-0 gap-1.5 sm:gap-2">
          {/* Dual Mode Segmented Pill */}
          <div className="liquid-glass flex h-9 sm:h-10 items-center gap-0.5 rounded-full p-1 text-[12px] font-medium">
            {([
              { id: 'cyclotron' as ExperimentMode, label: '回旋加速器' },
              { id: 'mass-spec' as ExperimentMode, label: '质谱仪' },
            ]).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => updateConfig({ mode: m.id })}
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
            onClick={handleLaunch}
            className="liquid-glass flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
          >
            <Sparkles className="hidden sm:block h-3.5 w-3.5 text-amber-600" />
            发射
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'notes' ? 'none' : 'notes'))}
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
            onClick={() => setActivePopover((p) => (p === 'data' ? 'none' : 'data'))}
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
            onClick={() => setActivePopover((p) => (p === 'params' ? 'none' : 'params'))}
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-medium transition-all duration-200 active:scale-95 cursor-pointer ${
              activePopover === 'params'
                ? 'bg-slate-900/90 text-white shadow-md backdrop-blur-xl'
                : 'liquid-glass text-slate-700 hover:text-slate-950'
            }`}
          >
            <SlidersHorizontal className="hidden sm:block h-3.5 w-3.5" />
            参数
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

        {/* Notes Popover */}
        {activePopover === 'notes' && (
          <div className="flex w-full justify-center sm:justify-end">
            <NotesSheet
              moduleId="cyclotron-mass-spec"
              moduleTitle="回旋加速器与质谱仪"
              onClose={() => setActivePopover('none')}
            />
          </div>
        )}

        {/* Data & Formula Analysis Popover */}
        {activePopover === 'data' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet lab-scroll pointer-events-auto w-full max-w-[360px] sm:w-[348px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3.5 flex items-center justify-between">
                <div>
                  <span className="text-[15px] font-semibold tracking-tight">数据与规律</span>
                  <span className="ml-2 text-[11.5px] font-medium text-slate-500">
                    {isCyclotron ? `${cyc.particle.symbol} ${cyc.particle.name}` : '同位素分离谱'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {isCyclotron ? (
                <>
                  {/* Primary Hero Metrics */}
                  <div className="mb-3.5 grid grid-cols-2 divide-x divide-slate-900/[0.08] rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 tabular-nums">
                    <div className="pr-3">
                      <div className="text-[11px] font-semibold text-slate-500">最大动能 Ekmax</div>
                      <div className="mt-1 flex items-baseline gap-1">
                        <span className="text-[22px] font-semibold leading-none tracking-tight text-rose-700">
                          {cyc.maxEnergyMev.toFixed(2)}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400">MeV</span>
                      </div>
                      <div className="mt-1.5 text-[11px] font-medium text-slate-500">
                        加速次数 {cyc.currentStep} / {cyc.totalAccelerations}
                      </div>
                    </div>

                    <div className="pl-3.5 text-right">
                      <div className="text-[11px] font-semibold text-slate-500">回旋周期 T</div>
                      <div className="mt-1 flex items-baseline justify-end gap-1">
                        <span className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">
                          {cyc.periodNs.toFixed(1)}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400">ns</span>
                      </div>
                      <div className="mt-1.5 text-[11px] font-medium text-slate-500">
                        交变频率 {cyc.frequencyMhz.toFixed(2)} MHz
                      </div>
                    </div>
                  </div>

                  {/* Formula Breakdown */}
                  <div className="mb-3.5 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">最大动能公式</span>
                      <span className="font-semibold text-rose-700">Ekmax = q²B²R² / 2m</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">第 n 次半径</span>
                      <span className="font-medium text-slate-800">
                        Rn = √(2nmU / q) / B
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">当前实时半径</span>
                      <span className="font-medium text-emerald-700">
                        {(cyc.currentRadiusM * 100).toFixed(1)} cm / {(config.cyclotronRM * 100).toFixed(1)} cm
                      </span>
                    </div>
                  </div>

                  {/* Quick Verification Actions */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({
                          cyclotronUKv: config.cyclotronUKv >= 350 ? 150 : 400,
                        })
                      }
                      className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
                    >
                      变电压 U
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({
                          cyclotronB: config.cyclotronB >= 1.3 ? 0.8 : 1.4,
                        })
                      }
                      className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white cursor-pointer"
                    >
                      变磁场 B
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig({
                          particleId:
                            config.particleId === 'proton'
                              ? 'deuteron'
                              : config.particleId === 'deuteron'
                                ? 'alpha'
                                : 'proton',
                        })
                      }
                      className="rounded-full bg-slate-900 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
                    >
                      换粒子
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Primary Hero Metrics for Mass Spec */}
                  <div className="mb-3.5 grid grid-cols-2 divide-x divide-slate-900/[0.08] rounded-[20px] bg-white/64 p-3.5 ring-1 ring-white/85 tabular-nums">
                    <div className="pr-3">
                      <div className="text-[11px] font-semibold text-slate-500">筛选速度 v₀</div>
                      <div className="mt-1 flex items-baseline gap-1">
                        <span className="text-[22px] font-semibold leading-none tracking-tight text-amber-700">
                          {ms.selectedVelocityKms.toFixed(0)}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400">km/s</span>
                      </div>
                      <div className="mt-1.5 text-[11px] font-medium text-slate-500">
                        v₀ = E / B₁
                      </div>
                    </div>

                    <div className="pl-3.5 text-right">
                      <div className="text-[11px] font-semibold text-slate-500">探针位置 d</div>
                      <div className="mt-1 flex items-baseline justify-end gap-1">
                        <span className="text-[22px] font-semibold leading-none tracking-tight text-sky-700">
                          {ms.probePosCm.toFixed(2)}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400">cm</span>
                      </div>
                      <div className="mt-1.5 text-[11px] font-medium text-slate-500">
                        推算 m/q 约 {ms.probeMassChargeUnit.toFixed(2)} u/e
                      </div>
                    </div>
                  </div>

                  {/* 3 Isotope Landing Positions */}
                  <div className="mb-3.5 space-y-1.5 rounded-[18px] bg-white/55 px-3.5 py-2.5 text-[12px] text-slate-700 ring-1 ring-white/75 tabular-nums">
                    <div className="flex items-center justify-between border-b border-slate-900/[0.06] pb-1.5 text-[11px] font-semibold text-slate-500">
                      <span>同位素离子</span>
                      <span>打点直径 d = 2mv₀ / (qB₂)</span>
                    </div>
                    {ms.ions.map((res) => (
                      <div key={res.ion.id} className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {res.ion.symbol} {res.ion.name}
                        </span>
                        <span
                          className={`font-semibold ${
                            res.inRange ? 'text-slate-800' : 'text-rose-600'
                          }`}
                        >
                          {res.inRange ? `${res.diameterCm.toFixed(2)} cm` : '超出量程'}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Quick Snap Probe to Isotopes */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {ms.ions.map((res) => (
                      <button
                        key={res.ion.id}
                        type="button"
                        disabled={!res.inRange}
                        onClick={() =>
                          updateConfig({
                            probePosCm: Math.min(24.5, Math.max(0.5, res.diameterCm)),
                          })
                        }
                        className="rounded-full bg-white/78 py-1.5 text-[11.5px] font-medium text-slate-700 ring-1 ring-slate-900/[0.08] transition hover:bg-white disabled:opacity-40 cursor-pointer"
                      >
                        对准 {res.ion.symbol}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Secondary Parameters Popover */}
        {activePopover === 'params' && (
          <div className="flex w-full justify-center sm:justify-end">
            <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[316px] rounded-[26px] p-4 sm:p-5 text-slate-900">
              <div className="mb-3.5 flex items-center justify-between">
                <span className="text-[15px] font-semibold tracking-tight">装置参数</span>
                <button
                  type="button"
                  onClick={() => setActivePopover('none')}
                  aria-label="关闭"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-4 tabular-nums">
                {isCyclotron ? (
                  <>
                    <div>
                      <div className="mb-1.5 text-[12px] font-medium text-slate-700">
                        加速粒子种类
                      </div>
                      <SegmentedControl<CyclotronParticleId>
                        options={CYCLOTRON_PARTICLES.map((p) => ({
                          value: p.id,
                          label: `${p.symbol} ${p.name}`,
                        }))}
                        value={config.particleId}
                        onChange={(particleId) => updateConfig({ particleId })}
                        size="sm"
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[12px]">
                        <span className="font-medium text-slate-700">D形盒半径 Rmax</span>
                        <span className="font-semibold text-emerald-700">
                          {(config.cyclotronRM * 100).toFixed(1)} cm
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={CYCLOTRON_MIN_R_M}
                        max={CYCLOTRON_MAX_R_M}
                        step={0.005}
                        value={config.cyclotronRM}
                        onChange={(e) =>
                          updateConfig({ cyclotronRM: parseFloat(e.target.value) })
                        }
                        aria-label="D形盒半径"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[12px]">
                        <span className="font-medium text-slate-700">选择器磁场 B₁</span>
                        <span className="font-semibold text-emerald-700">
                          {config.selectorB1.toFixed(2)} T
                        </span>
                      </div>
                      <input
                        type="range"
                        className="ios-slider w-full"
                        min={MASS_SPEC_MIN_B1}
                        max={MASS_SPEC_MAX_B1}
                        step={0.01}
                        value={config.selectorB1}
                        onChange={(e) =>
                          updateConfig({ selectorB1: parseFloat(e.target.value) })
                        }
                        aria-label="速度选择器磁场"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-slate-700">
                        显示非选定速度偏转束
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateConfig({ showStrayBeams: !config.showStrayBeams })
                        }
                        className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                          config.showStrayBeams
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-200/80 text-slate-600'
                        }`}
                      >
                        {config.showStrayBeams ? '已开启' : '已隐藏'}
                      </button>
                    </div>
                  </>
                )}

                {/* Playback Speed & Play/Pause */}
                <div className="flex items-center justify-between pt-1 border-t border-slate-900/[0.08]">
                  <SegmentedControl<number>
                    options={[
                      { value: 0.5, label: '0.5×' },
                      { value: 1.0, label: '1.0×' },
                      { value: 2.0, label: '2.0×' },
                    ]}
                    value={config.speedScale}
                    onChange={(speedScale) => updateConfig({ speedScale })}
                    size="sm"
                  />

                  <button
                    type="button"
                    onClick={() => updateConfig({ isPlaying: !config.isPlaying })}
                    className="flex items-center gap-1 rounded-full bg-slate-900 px-3.5 py-1.5 text-[12px] font-medium text-white transition hover:bg-slate-800 cursor-pointer"
                  >
                    {config.isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        暂停
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        播放
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating Camera Presets & Core Parameter Dock */}
      <BottomStageBar
        presets={CAMERA_PRESETS}
        activePreset={activePreset}
        focusMode={focusMode}
        onSelectPreset={handleSelectPreset}
        onToggleFocus={onToggleFocus}
        centerSlot={controlDock}
      />
    </div>
  );
};
